import json
from pathlib import Path
import re
import unittest
import yaml

ROOT = Path(__file__).resolve().parents[1]

class Distribution(unittest.TestCase):
    def test_mcp_transport_endpoint(self):
        config=json.loads((ROOT/'.mcp.json').read_text())
        self.assertEqual(config['mcpServers']['creo-memories']['url'],
                         'https://mcp.creo-memories.in/mcp')

    def test_manifests_and_skills(self):
        claude = json.loads((ROOT/'.claude-plugin/plugin.json').read_text())
        codex = json.loads((ROOT/'.codex-plugin/plugin.json').read_text())
        for key, value in claude.items():
            self.assertEqual(codex[key], value, key)
        self.assertEqual(codex['skills'],'./skills/')
        self.assertRegex(claude['version'],r'^\d+\.\d+\.\d+$')
        self.assertIn('## ['+claude['version']+']',(ROOT/'CHANGELOG.md').read_text())
        if (ROOT/'.mcp.json').exists():
            self.assertEqual(codex['mcpServers'],'./.mcp.json')
            self.assertTrue(json.loads((ROOT/'.mcp.json').read_text())['mcpServers'])
        for path in (ROOT/'skills').glob('*/SKILL.md'):
            data=yaml.safe_load(path.read_text().split('---',2)[1])
            self.assertEqual(data['name'],path.parent.name)
            self.assertTrue(data['description'])
            self.assertEqual(data['metadata']['version'],claude['version'])
            self.assertLessEqual(set(data),{'name','description','license','metadata','allowed-tools'})
            self.assertTrue(all(isinstance(v,str) for v in data['metadata'].values()))

    def test_shell_variables_are_not_followed_by_non_ascii(self):
        # macOS の /bin/bash 3.2 は UTF-8 の locale で、`$rc、` の「、」のバイトを変数名の続きとして読む。
        # set -u の script はそこで unbound variable になって止まる (bash 5 と CI の ubuntu では通るので気づけない)。
        # `${rc}、` と書く
        for path in sorted(ROOT.rglob('*.sh')):
            for n, line in enumerate(path.read_text().splitlines(), 1):
                if line.lstrip().startswith('#'): continue
                self.assertIsNone(re.search(r'\$[A-Za-z_][A-Za-z0-9_]*[^\x00-\x7f]', line), f'{path}:{n}: {line.strip()}')

    def test_local_references_and_hook_scripts(self):
        for path in [ROOT/'README.md',*(ROOT/'skills').rglob('*.md'),*(ROOT/'commands').glob('*.md'),*(ROOT/'docs').rglob('*.md')]:
            for target in re.findall(r'\]\(([^)]+)\)',path.read_text()):
                if '://' in target or target.startswith('#'): continue
                self.assertTrue((path.parent/target.split('#')[0]).exists(),f'{path}: {target}')
        path=ROOT/'hooks/hooks.json'
        if path.exists():
            for groups in json.loads(path.read_text())['hooks'].values():
                for group in groups:
                    for hook in group['hooks']:
                        self.assertEqual(hook['type'],'command')
                        for target in re.findall(r'\$\{CLAUDE_PLUGIN_ROOT\}/([^"\s]+)',hook['command']):
                            self.assertTrue((ROOT/target).is_file(),target)

    def test_thread_skill_routes_to_recipes_without_duplication(self):
        # thread スキルは判断軸と運用の骨格だけを持ち、API の正本は recipes.md の 7 に置く (Prose Last)
        skill=(ROOT/'skills/thread/SKILL.md').read_text()
        self.assertIn('](../creo-memories/reference/recipes.md#',skill)
        self.assertIn('close_thread',skill)
        # API の例 (KDL の雛形・close_thread の引数例) を写さない
        self.assertNotIn('```',skill.split('---',2)[2])
        # 正本側からも thread スキルへ辿れる
        self.assertIn('](../../thread/SKILL.md)',(ROOT/'skills/creo-memories/reference/recipes.md').read_text())
        self.assertIn('](../thread/SKILL.md)',(ROOT/'skills/creo-memories/SKILL.md').read_text())

    def test_calibrate_skill_routes_to_creo_memories_and_enforces_human_gate(self):
        skill=(ROOT/'skills/calibrate/SKILL.md').read_text()
        self.assertIn('](../creo-memories/SKILL.md)',skill)
        self.assertIn('](../creo-memories/reference/recipes.md#',skill)
        self.assertIn('supersede',skill)
        self.assertIn('GO',skill)
        for retired in ('conceptIds','concept_','Local Canon'):
            self.assertNotIn(retired,skill)
        self.assertIn('](../calibrate/SKILL.md)',(ROOT/'skills/creo-memories/SKILL.md').read_text())
        self.assertIn('](../../calibrate/SKILL.md)',(ROOT/'skills/creo-memories/reference/agent-atlas.md').read_text())

    def test_mine_skill_routes_to_creo_memories_and_enforces_human_gate(self):
        skill=(ROOT/'skills/mine/SKILL.md').read_text()
        self.assertIn('](../creo-memories/SKILL.md)',skill)
        self.assertIn('](../creo-memories/reference/agent-atlas.md)',skill)
        self.assertIn('](../calibrate/SKILL.md)',skill)
        self.assertIn('mine-transcripts.ts',skill)
        self.assertTrue((ROOT/'scripts/mine-transcripts.ts').is_file())
        self.assertIn('supersede',skill)
        self.assertIn('GO',skill)
        for retired in ('conceptIds','concept_','Local Canon'):
            self.assertNotIn(retired,skill)
        self.assertIn('](../mine/SKILL.md)',(ROOT/'skills/creo-memories/SKILL.md').read_text())
        self.assertIn('](../../mine/SKILL.md)',(ROOT/'skills/creo-memories/reference/agent-atlas.md').read_text())
        self.assertIn('skills/mine/',(ROOT/'README.md').read_text())

    def test_markdown_anchors_match_github_heading_slugs(self):
        # test_local_references は '#' 以降を見ないので、見出しの slug (GitHub の規則) と照合する
        import unicodedata
        def slug(heading):
            heading=heading.strip().lower()
            kept=''.join(c for c in heading if c in ' -' or unicodedata.category(c)[0] in 'LMN' or unicodedata.category(c)=='Pc')
            return kept.replace(' ','-')
        def anchors(path):
            text=re.sub(r'```.*?```','',path.read_text(),flags=re.S)
            return {slug(m) for m in re.findall(r'^#{1,6} (.+)$',text,flags=re.M)}
        for path in [ROOT/'README.md',*(ROOT/'skills').rglob('*.md'),*(ROOT/'docs').rglob('*.md')]:
            for target in re.findall(r'\]\(([^)]+)\)',path.read_text()):
                if '://' in target or '#' not in target: continue
                file,anchor=target.split('#',1)
                dest=path if not file else path.parent/file
                if dest.suffix!='.md': continue
                self.assertIn(anchor,anchors(dest),f'{path}: {target}')
