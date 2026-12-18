from pathlib import Path
import os
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'scripts/infer-atlas.sh'


def infer(dir_name: str, vp_kdl: str | None = None) -> str:
    # git repo ではない dir で走らせ、dir 名から推定させる (継いだ GIT_* で本物の repo を触らない)
    env = {k: v for k, v in os.environ.items() if not k.startswith('GIT_')}
    with tempfile.TemporaryDirectory() as tmp:
        target = Path(tmp) / dir_name
        target.mkdir()
        if vp_kdl is not None:
            (target / '.vp.kdl').write_text(vp_kdl)
        result = subprocess.run(['bash', str(SCRIPT), str(target)], text=True, capture_output=True, env=env)
        return result.stdout.strip()


class InferAtlas(unittest.TestCase):
    def test_repo_name_matching_the_atlas_passes_through(self):
        # 2026-11-04: Atlas を creoui → creo-ui に改名 (slug も)。repo 名と同じなので alias は要らない
        self.assertEqual(infer('creo-ui'), 'creo-ui')

    def test_old_directory_name_maps_to_the_renamed_atlas(self):
        self.assertEqual(infer('creoui'), 'creo-ui')

    def test_unknown_repo_name_is_returned_as_is(self):
        self.assertEqual(infer('ghost-repo'), 'ghost-repo')

    def test_aliases_match_existing_atlases(self):
        self.assertEqual(infer('plugin-creo-memories'), 'creo-memories')
        self.assertEqual(infer('go-fast-packing'), 'Go Fastpacking')
        self.assertEqual(infer('bikeboy'), 'Ladyland')
        self.assertEqual(infer('bikeboy-ladyland'), 'Ladyland')
        self.assertEqual(infer('objectrecords'), 'Object Records')
        self.assertEqual(infer('objectrecords-io'), 'Object Records')

    def test_vp_kdl_takes_precedence_over_dir_name_and_alias(self):
        kdl = 'name "Custom"\n\ncreo {\n    atlas "custom-atlas"\n}\n'
        self.assertEqual(infer('plugin-chronista-style', vp_kdl=kdl), 'custom-atlas')

    def test_vp_kdl_without_creo_atlas_falls_back(self):
        kdl = 'name "No Creo"\n// creo { atlas "ignored" }\n'
        self.assertEqual(infer('plugin-chronista-style', vp_kdl=kdl), 'chronista-plugins')

    def test_vp_kdl_is_read_from_git_toplevel_when_in_subdir(self):
        if subprocess.run(['git', '--version'], capture_output=True).returncode != 0:
            self.skipTest('git が無い')
        env = {k: v for k, v in os.environ.items() if not k.startswith('GIT_')}
        with tempfile.TemporaryDirectory() as tmp:
            repo = Path(tmp) / 'some-repo'
            repo.mkdir()
            subprocess.run(['git', 'init', '-q'], cwd=repo, env=env, check=True)
            (repo / '.vp.kdl').write_text('creo {\n  atlas "from-root"\n}\n')
            sub = repo / 'nested/dir'
            sub.mkdir(parents=True)
            result = subprocess.run(['bash', str(SCRIPT), str(sub)], text=True, capture_output=True, env=env)
            self.assertEqual(result.stdout.strip(), 'from-root')


if __name__ == '__main__':
    unittest.main()
