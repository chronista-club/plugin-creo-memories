import { describe, expect, test } from 'bun:test'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  cleanUserText,
  collectSessions,
  detectSignals,
  formatMarkdown,
  main,
  matchesProject,
  normalizeProjectRoot,
  parseArgs,
  redactSecrets,
} from '../scripts/mine-transcripts'

function withTempDir<T>(fn: (dir: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), 'creo-mine-test-'))
  try {
    return fn(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function writeJsonl(path: string, rows: unknown[]): void {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, `${rows.map(r => JSON.stringify(r)).join('\n')}\n`, 'utf8')
}

describe('normalizeProjectRoot & matchesProject', () => {
  test('normalizes VP lanes, sibling -wt worktrees, and trailing slashes', () => {
    expect(normalizeProjectRoot('/workspace/my-app/')).toBe('/workspace/my-app')
    expect(
      normalizeProjectRoot('/workspace/my-app/.vp/lanes/feature-a/packages/ui')
    ).toBe('/workspace/my-app')
    expect(
      normalizeProjectRoot('/workspace/my-app-wt/bugfix-1/src/index.ts')
    ).toBe('/workspace/my-app')
    expect(matchesProject('/workspace/my-app/packages/core', '/workspace/my-app')).toBe(
      true
    )
    expect(
      matchesProject('/workspace/my-app/.vp/lanes/lane-x', '/workspace/my-app')
    ).toBe(true)
    expect(matchesProject('/workspace/my-app-wt/topic-y', '/workspace/my-app')).toBe(
      true
    )
    expect(matchesProject('/workspace/other-app', '/workspace/my-app')).toBe(
      false
    )
    expect(matchesProject('/workspace/my-app2', '/workspace/my-app')).toBe(false)
  })
})

describe('redactSecrets, cleanUserText, & detectSignals', () => {
  test('redacts known API key, token, JWT, and Bearer formats', () => {
    const raw = [
      `key=${['creo', 'abcdefghijklmnopqrstuvwxyz1234'].join('_')}`,
      `openai=${['sk', 'abcdefghijklmnopqrstuvwxyz1234'].join('-')}`,
      `gh=${['ghp', '1234567890abcdefghij1234567890'].join('_')}`,
      `ghp=${['github_pat', '1234567890abcdefghij1234'].join('_')}`,
      `slack=${['xoxb', '123456789012', '123456789012'].join('-')}`,
      `slacke=${['xoxe', '1', '12345678901234567890'].join('-')}`,
      `slackc=${['xoxc', '12345678901234567890'].join('-')}`,
      `slackapp=${['xapp', '1', '12345678901234567890'].join('-')}`,
      `jwt=${['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjM0NTY3ODkwMTIifQ', 'abcdefghijklmnopqrstuvwx'].join('.')}`,
      `Authorization: Bearer ${'a'.repeat(30)}`,
      `Authorization: bearer ${'b'.repeat(30)}`,
      `google1=${['AI', 'za'].join('')}${'A'.repeat(35)}`,
      `google2=${['AQ', 'Ab8'].join('.')}${'B'.repeat(36)}`,
      `MY_${['creo', 'abcdefghijklmnopqrstuvwxyz1234'].join('_')}`,
    ].join('\n')
    const out = redactSecrets(raw)
    expect(out).toContain('key=creo_[REDACTED]')
    expect(out).toContain('openai=sk-[REDACTED]')
    expect(out).toContain('gh=[REDACTED_GH_TOKEN]')
    expect(out).toContain('ghp=[REDACTED_GH_TOKEN]')
    expect(out).toContain('slack=[REDACTED_SLACK_TOKEN]')
    expect(out).toContain('slacke=[REDACTED_SLACK_TOKEN]')
    expect(out).toContain('slackc=[REDACTED_SLACK_TOKEN]')
    expect(out).toContain('slackapp=[REDACTED_SLACK_TOKEN]')
    expect(out).toContain('jwt=[REDACTED_JWT]')
    expect(out).toContain('Authorization: Bearer [REDACTED]')
    expect(out).toContain('google1=[REDACTED_GOOGLE_KEY]')
    expect(out).toContain('google2=[REDACTED_GOOGLE_KEY]')
    expect(out).not.toContain(['AI', 'za'].join(''))
    expect(out).not.toContain(['AQ', 'Ab8'].join('.'))
    expect(out).toContain('MY_creo_[REDACTED]')
    expect(out).not.toContain(`bearer ${'b'.repeat(20)}`)
  })

  test('strips boilerplate XML, VP wire lines, bare slash commands, and collapses long code blocks', () => {
    const longBlock = `\`\`\`ts\n${Array.from({ length: 12 }, (_, i) => `const x${i} = ${i}`).join('\n')}\n\`\`\``
    const raw = [
      '<system-reminder>internal note</system-reminder>',
      '<task-notification><status>done</status></task-notification>',
      '📨 wire: command arrived',
      '[VP wire] unread 1',
      'Please keep diffs minimal.',
      longBlock,
    ].join('\n')
    const cleaned = cleanUserText(raw)
    expect(cleaned).toBe('Please keep diffs minimal.\n```\n[code block omitted]\n```')
    expect(cleanUserText('/compact')).toBe('')
    expect(cleanUserText('<environment_context><cwd>/x</cwd></environment_context>')).toBe(
      ''
    )
    expect(cleanUserText('# VP handoff\nline 2')).toBe('')
    expect(
      cleanUserText(
        '📨 wire（message_id=01a2a776-5d3f-734a-8e58-381aa2d77b09）— 受領時に ack 済み。wire_recv / wire_ack は呼ばなくてよい。\nagent@repo: Do not refactor.'
      )
    ).toBe('')
    expect(cleanUserText('📨 wire： fullwidth colon header')).toBe('')
    expect(cleanUserText('📬 wire: mailbox header')).toBe('')
    expect(
      cleanUserText(
        '📨 wire（message_id=01a2a776-5d3f-734a-8e58-381aa2d77b09）\n\nこれに対して、テストを先に書いてほしい。'
      )
    ).toContain('テストを先に書いてほしい。')
    expect(
      cleanUserText(
        '[委譲 dlg-5d5c75e4-0ce7-4cf0-9ed6-b536996ba782] について質問。\n次から日本語で返して'
      )
    ).toContain('次から日本語で返して')
    expect(
      cleanUserText(
        '[委譲 dlg-5d5c75e4-0ce7-4cf0-9ed6-b536996ba782] agent@dark-night からタスクを委譲されました:\n詳細'
      )
    ).toBe('')
    expect(
      cleanUserText(
        'root から task が届いています。 mcp__vantage-point__wire_recv で確認、 内容に従って着手してください。'
      )
    ).toBe('')
    expect(
      cleanUserText('<system-reminder>x</system-reminder>\n# AGENTS.md instructions for repo')
    ).toBe('')
    expect(
      cleanUserText('hello\n<permissions instructions>secret</permissions instructions>')
    ).toBe('hello')
    expect(
      cleanUserText('İ'.repeat(5) + '<system-reminder>secret</system-reminder>keep')
    ).toBe('İİİİİkeep')
    // Linear-time safety against repeated unclosed tags, malformed closers, and repeated まだ
    const t0 = performance.now()
    cleanUserText('<system-reminder>'.repeat(20000))
    cleanUserText('<system-reminder>'.repeat(20000) + '</system-reminderX>')
    detectSignals(`${'まだ'.repeat(20000)}x`)
    expect(performance.now() - t0).toBeLessThan(200)
  })

  test('detects bilingual correction, prohibition, and preference signals', () => {
    expect(detectSignals('違う、そうじゃなくてテストを先に書いて')).toContain(
      'correction'
    )
    expect(detectSignals('Wait, not that file — revert that change')).toContain(
      'correction'
    )
    expect(detectSignals('勝手に削除しないでください')).toContain('prohibition')
    expect(detectSignals("Please don't run force push")).toContain('prohibition')
    expect(detectSignals('基本は TypeScript にして統一したい')).toContain(
      'preference'
    )
    expect(detectSignals('Always prefer strict types by default')).toContain(
      'preference'
    )
  })
})

describe('multi-host transcript collectors & CLI', () => {
  test('extracts Claude, Codex, and Antigravity sessions while filtering subagents and boilerplate', () => {
    withTempDir(dir => {
      const claudeDir = join(dir, 'claude')
      const codexDir = join(dir, 'codex')
      const agyDir = join(dir, 'agy')

      // Claude: top-level session + subagent file (must be ignored)
      writeJsonl(join(claudeDir, '-workspace-my-app', 'session-claude-1.jsonl'), [
        {
          type: 'assistant',
          isSidechain: false,
          cwd: '/workspace/my-app',
          sessionId: 'session-claude-1',
          timestamp: '2026-12-20T01:00:00Z',
          message: {
            role: 'assistant',
            content: [
              { type: 'thinking', thinking: 'secret chain of thought' },
              { type: 'tool_use', name: 'bash', input: {} },
              { type: 'text', text: 'Updated the script with Python.' },
            ],
          },
        },
        {
          type: 'user',
          isSidechain: false,
          isMeta: false,
          cwd: '/workspace/my-app',
          sessionId: 'session-claude-1',
          timestamp: '2026-12-20T01:01:00Z',
          message: {
            role: 'user',
            content: [
              { type: 'tool_result', content: 'ignored tool output' },
              {
                type: 'text',
                text: '<system-reminder>ignore</system-reminder>\n違う、Python ではなく TypeScript にして',
              },
            ],
          },
        },
        {
          type: 'user',
          isSidechain: false,
          isMeta: true,
          cwd: '/workspace/my-app',
          sessionId: 'session-claude-1',
          timestamp: '2026-12-20T01:02:00Z',
          message: { role: 'user', content: 'meta turn ignored' },
        },
        {
          type: 'user',
          isSidechain: false,
          turnOrigin: 'host_synthetic',
          cwd: '/workspace/my-app',
          sessionId: 'session-claude-1',
          timestamp: '2026-12-20T01:02:30Z',
          message: { role: 'user', content: 'synthetic ignored' },
        },
        {
          type: 'user',
          isSidechain: false,
          promptSource: 'system',
          cwd: '/workspace/my-app',
          sessionId: 'session-claude-1',
          timestamp: '2026-12-20T01:02:45Z',
          message: { role: 'user', content: 'system prompt ignored' },
        },
        {
          type: 'user',
          isSidechain: true,
          cwd: '/workspace/my-app',
          sessionId: 'session-claude-1',
          timestamp: '2026-12-20T01:02:50Z',
          message: { role: 'user', content: 'sidechain ignored' },
        },
        {
          type: 'user',
          isSidechain: false,
          cwd: '/workspace/my-app',
          sessionId: 'session-claude-1',
          timestamp: '2026-12-20T01:03:00Z',
          message: {
            role: 'user',
            content: 'OK',
          },
        },
      ])
      writeJsonl(
        join(
          claudeDir,
          '-workspace-my-app',
          'session-claude-1',
          'subagents',
          'sub-1.jsonl'
        ),
        [
          {
            type: 'user',
            cwd: '/workspace/my-app',
            timestamp: '2026-12-20T01:00:00Z',
            message: { role: 'user', content: 'subagent turn 1' },
          },
          {
            type: 'user',
            cwd: '/workspace/my-app',
            timestamp: '2026-12-20T01:01:00Z',
            message: { role: 'user', content: 'subagent turn 2' },
          },
        ]
      )
      // Malformed JSONL line resilience
      writeFileSync(
        join(claudeDir, '-workspace-my-app', 'session-claude-bad.jsonl'),
        '{not valid json\n',
        'utf8'
      )

      // Codex: interactive vscode session + exec session + subagent session
      writeJsonl(join(codexDir, '2026', '12', '21', 'rollout-vscode.jsonl'), [
        {
          type: 'session_meta',
          timestamp: '2026-12-21T02:00:00Z',
          payload: {
            session_id: 'codex-vscode-1',
            cwd: '/workspace/my-app/.vp/lanes/lane-ui',
            originator: 'vantage_point',
            source: 'vscode',
          },
        },
        {
          type: 'response_item',
          timestamp: '2026-12-21T02:00:10Z',
          payload: {
            type: 'message',
            role: 'user',
            content: [
              { type: 'input_text', text: '# AGENTS.md instructions...' },
              {
                type: 'input_text',
                text: '<environment_context><cwd>/workspace/my-app</cwd></environment_context>',
              },
              { type: 'input_text', text: 'Please do not edit main directly.' },
            ],
          },
        },
        {
          type: 'response_item',
          timestamp: '2026-12-21T02:00:20Z',
          payload: {
            type: 'message',
            role: 'assistant',
            content: [{ type: 'output_text', text: 'I switched to a branch.' }],
          },
        },
        {
          type: 'response_item',
          timestamp: '2026-12-21T02:00:30Z',
          payload: {
            type: 'message',
            role: 'user',
            content: [
              { type: 'input_text', text: '📨 wire: command arrived' },
              {
                type: 'input_text',
                text: 'Always run tests before opening a PR. token=creo_1234567890abcdefghij',
              },
            ],
          },
        },
      ])
      writeJsonl(join(codexDir, '2026', '12', '21', 'rollout-exec.jsonl'), [
        {
          type: 'session_meta',
          timestamp: '2026-12-21T03:00:00Z',
          payload: {
            session_id: 'codex-exec-1',
            cwd: '/workspace/my-app',
            originator: 'codex_exec',
            source: 'exec',
          },
        },
        {
          type: 'response_item',
          timestamp: '2026-12-21T03:00:10Z',
          payload: {
            type: 'message',
            role: 'user',
            content: [{ type: 'input_text', text: 'exec task 1' }],
          },
        },
        {
          type: 'response_item',
          timestamp: '2026-12-21T03:00:20Z',
          payload: {
            type: 'message',
            role: 'user',
            content: [{ type: 'input_text', text: 'exec task 2' }],
          },
        },
      ])
      writeJsonl(join(codexDir, '2026', '12', '21', 'rollout-sub.jsonl'), [
        {
          type: 'session_meta',
          timestamp: '2026-12-21T04:00:00Z',
          payload: {
            session_id: 'codex-sub-1',
            cwd: '/workspace/my-app',
            originator: 'vantage_point',
            source: { subagent: { thread_spawn: { depth: 1 } } },
          },
        },
        {
          type: 'response_item',
          timestamp: '2026-12-21T04:00:10Z',
          payload: {
            type: 'message',
            role: 'user',
            content: [{ type: 'input_text', text: 'sub task 1' }],
          },
        },
        {
          type: 'response_item',
          timestamp: '2026-12-21T04:00:20Z',
          payload: {
            type: 'message',
            role: 'user',
            content: [{ type: 'input_text', text: 'sub task 2' }],
          },
        },
      ])

      // Antigravity: top-level with BOTH transcript_full.jsonl and transcript.jsonl + 0-user subagent
      const agyTop = join(agyDir, 'conv-top-1', '.system_generated', 'logs')
      writeJsonl(join(agyTop, 'transcript_full.jsonl'), [
        {
          source: 'SYSTEM_SDK',
          type: 'SYSTEM_MESSAGE',
          created_at: '2026-12-22T01:00:00Z',
          content: 'Active Workspaces:\n- /workspace/my-app-wt/phase2\n',
        },
        {
          source: 'USER_EXPLICIT',
          type: 'USER_INPUT',
          created_at: '2026-12-22T01:00:05Z',
          content:
            '<CONTEXT_SUMMARY>old summary</CONTEXT_SUMMARY><USER_REQUEST>\nこの書き方ではなく簡潔にして\n</USER_REQUEST><ADDITIONAL_METADATA>meta</ADDITIONAL_METADATA>',
        },
        {
          source: 'MODEL',
          type: 'PLANNER_RESPONSE',
          created_at: '2026-12-22T01:00:10Z',
          content: '簡潔な案に直しました。',
        },
        {
          source: 'USER_EXPLICIT',
          type: 'USER_INPUT',
          created_at: '2026-12-22T01:01:00Z',
          content:
            '<USER_REQUEST>\nテストなしの完了宣言はやめて\n</USER_REQUEST>',
        },
      ])
      writeJsonl(join(agyTop, 'transcript.jsonl'), [
        {
          source: 'USER_EXPLICIT',
          type: 'USER_INPUT',
          created_at: '2026-12-22T01:00:05Z',
          content: '<USER_REQUEST>should not be duplicated</USER_REQUEST>',
        },
        {
          source: 'USER_EXPLICIT',
          type: 'USER_INPUT',
          created_at: '2026-12-22T01:01:00Z',
          content: '<USER_REQUEST>should not be duplicated 2</USER_REQUEST>',
        },
      ])
      writeJsonl(
        join(agyDir, 'conv-sub-1', '.system_generated', 'logs', 'transcript_full.jsonl'),
        [
          {
            source: 'SYSTEM',
            type: 'SYSTEM_MESSAGE',
            created_at: '2026-12-22T02:00:00Z',
            content: 'Command Working Directory: /workspace/my-app\n',
          },
          {
            source: 'MODEL',
            type: 'PLANNER_RESPONSE',
            created_at: '2026-12-22T02:00:05Z',
            content: 'subagent reply',
          },
        ]
      )
      // Antigravity: real SessionStart hook fallback (no Active Workspaces header) + MODEL code mentioning Active Workspaces
      writeJsonl(
        join(agyDir, 'conv-top-2', '.system_generated', 'logs', 'transcript_full.jsonl'),
        [
          {
            source: 'SYSTEM_SDK',
            type: 'SYSTEM_MESSAGE',
            created_at: '2026-12-23T01:00:00Z',
            content: '## Chronista Session Context\n- Project dir: `my-app`\n',
          },
          {
            source: 'MODEL',
            type: 'PLANNER_RESPONSE',
            created_at: '2026-12-23T01:00:05Z',
            content: 'regex: Active Workspaces: not a real path',
          },
          {
            source: 'USER_EXPLICIT',
            type: 'USER_INPUT',
            created_at: '2026-12-23T01:00:10Z',
            content: '<USER_REQUEST>\nPlease avoid force push\n</USER_REQUEST>',
          },
          {
            source: 'USER_EXPLICIT',
            type: 'USER_INPUT',
            created_at: '2026-12-23T01:00:20Z',
            content: '<USER_REQUEST>\nKeep functions small\n</USER_REQUEST>',
          },
        ]
      )

      const opts = parseArgs([
        '--project',
        '/workspace/my-app',
        '--since',
        'all',
        '--claude-dir',
        claudeDir,
        '--codex-dir',
        codexDir,
        '--agy-dir',
        agyDir,
        '--format',
        'json',
      ])
      if (opts === 'help') throw new Error('unexpected help')

      const result = collectSessions(opts)
      expect(result.stats.byHost).toEqual({
        claude: 1,
        codex: 1,
        antigravity: 2,
      })
      expect(result.stats.emittedSessions).toBe(4)

      const agy = result.sessions.find(s => s.sessionId === 'conv-top-1')!
      expect(agy.projectRoot).toBe('/workspace/my-app')
      expect(agy.turns.map(t => t.text)).toEqual([
        'この書き方ではなく簡潔にして',
        'テストなしの完了宣言はやめて',
      ])
      expect(agy.turns[1]?.prevAssistant).toBe('簡潔な案に直しました。')
      expect(agy.turns[0]?.signals).toContain('correction')
      expect(agy.turns[1]?.signals).toContain('prohibition')

      const agyHook = result.sessions.find(s => s.sessionId === 'conv-top-2')!
      expect(agyHook.projectRoot).toBeUndefined()
      expect(agyHook.projectName).toBe('my-app')

      const codex = result.sessions.find(s => s.host === 'codex')!
      expect(codex.projectRoot).toBe('/workspace/my-app')
      expect(codex.turns[0]?.text).toBe('Please do not edit main directly.')
      expect(codex.turns[1]?.text).toBe(
        'Always run tests before opening a PR. token=creo_[REDACTED]'
      )
      expect(codex.turns[1]?.signals).toContain('preference')

      const claude = result.sessions.find(s => s.host === 'claude')!
      expect(claude.turns[0]?.text).toBe('違う、Python ではなく TypeScript にして')
      expect(claude.turns[0]?.prevAssistant).toBe(
        'Updated the script with Python.'
      )
      expect(claude.turns[0]?.signals).toContain('correction')
      expect(claude.turns[0]?.signals).toContain('preference')
      expect(claude.turns[1]?.ack).toBe(true)

      const signalsOpts = parseArgs([
        '--project',
        '/workspace/my-app',
        '--since',
        'all',
        '--signals-only',
        '--claude-dir',
        claudeDir,
        '--codex-dir',
        codexDir,
        '--agy-dir',
        agyDir,
      ])
      if (signalsOpts === 'help') throw new Error('unexpected help')
      const sigRes = collectSessions(signalsOpts)
      expect(sigRes.stats.emittedTurns).toBe(6)
      expect(formatMarkdown(sigRes)).toContain('## [antigravity]')

      const withSubs = parseArgs([
        '--project',
        '/workspace/my-app',
        '--since',
        'all',
        '--include-subagents',
        '--hosts',
        'codex',
        '--claude-dir',
        claudeDir,
        '--codex-dir',
        codexDir,
        '--agy-dir',
        agyDir,
      ])
      if (withSubs === 'help') throw new Error('unexpected help')
      expect(collectSessions(withSubs).stats.byHost.codex).toBe(3)

      const outPath = join(dir, 'nested', 'out.json')
      const exitCode = main([
        '--project',
        '/workspace/my-app',
        '--since',
        'all',
        '--claude-dir',
        claudeDir,
        '--codex-dir',
        codexDir,
        '--agy-dir',
        agyDir,
        '--format',
        'json',
        '--out',
        outPath,
      ])
      expect(exitCode).toBe(0)
      const parsedOut = JSON.parse(readFileSync(outPath, 'utf8'))
      expect(parsedOut.stats.emittedSessions).toBe(4)

      // Circular symlink resilience in codexDir + 0-byte transcript_full.jsonl fallback in agyDir
      symlinkSync(codexDir, join(codexDir, 'loop'))
      const agyFallback = join(agyDir, 'conv-fallback', '.system_generated', 'logs')
      mkdirSync(agyFallback, { recursive: true })
      writeFileSync(join(agyFallback, 'transcript_full.jsonl'), '', 'utf8')
      writeJsonl(join(agyFallback, 'transcript.jsonl'), [
        {
          source: 'SYSTEM_SDK',
          type: 'SYSTEM_MESSAGE',
          created_at: 'not-a-valid-date',
          content: '- Project dir: `my-app`\n',
        },
        {
          source: 'USER_EXPLICIT',
          type: 'USER_INPUT',
          created_at: '2026-12-24T01:00:00Z',
          content: '<USER_REQUEST>fallback turn 1</USER_REQUEST>',
        },
        {
          source: 'USER_EXPLICIT',
          type: 'USER_INPUT',
          created_at: '2026-12-24T01:01:00Z',
          content: '<USER_REQUEST>fallback turn 2</USER_REQUEST>',
        },
      ])
      const loopOpts = parseArgs([
        '--project',
        '/workspace/my-app',
        '--since',
        'all',
        '--claude-dir',
        claudeDir,
        '--codex-dir',
        codexDir,
        '--agy-dir',
        agyDir,
      ])
      if (loopOpts === 'help') throw new Error('unexpected help')
      const loopRes = collectSessions(loopOpts)
      expect(loopRes.stats.byHost.antigravity).toBe(3)
      expect(loopRes.stats.byHost.codex).toBe(1)

      // Excludes old internal timestamps even when file mtime is fresh, and deduplicates (host, sessionId)
      const oldTimestampPath = join(claudeDir, '-workspace-old-name', 'session-old-ts.jsonl')
      writeJsonl(oldTimestampPath, [
        {
          type: 'user',
          cwd: '/workspace/my-app',
          sessionId: 'session-old-ts',
          timestamp: '2026-06-15T00:00:00Z',
          message: { role: 'user', content: 'old turn 1' },
        },
        {
          type: 'user',
          cwd: '/workspace/my-app',
          sessionId: 'session-old-ts',
          timestamp: '2026-06-15T00:05:00Z',
          message: { role: 'user', content: 'old turn 2' },
        },
      ])
      writeJsonl(join(claudeDir, '-workspace-old-name', 'session-dup.jsonl'), [
        {
          type: 'user',
          cwd: '/workspace/my-app',
          sessionId: 'session-dup',
          timestamp: '2026-12-29T01:00:00Z',
          message: { role: 'user', content: 'dup copy short 1' },
        },
        {
          type: 'user',
          cwd: '/workspace/my-app',
          sessionId: 'session-dup',
          timestamp: '2026-12-29T01:01:00Z',
          message: { role: 'user', content: 'dup copy short 2' },
        },
      ])
      writeJsonl(join(claudeDir, '-workspace-my-app', 'session-dup-longer.jsonl'), [
        {
          type: 'user',
          cwd: '/workspace/my-app',
          sessionId: 'session-dup',
          timestamp: '2026-12-29T01:00:00Z',
          message: { role: 'user', content: 'dup copy long 1' },
        },
        {
          type: 'user',
          cwd: '/workspace/my-app',
          sessionId: 'session-dup',
          timestamp: '2026-12-29T01:01:00Z',
          message: { role: 'user', content: 'dup copy long 2' },
        },
        {
          type: 'user',
          cwd: '/workspace/my-app',
          sessionId: 'session-dup',
          timestamp: '2026-12-29T01:02:00Z',
          message: { role: 'user', content: 'dup copy long 3' },
        },
      ])
      const recentOpts = parseArgs(
        [
          '--project',
          '/workspace/my-app',
          '--since',
          '30d',
          '--hosts',
          'claude',
          '--claude-dir',
          claudeDir,
          '--codex-dir',
          codexDir,
          '--agy-dir',
          agyDir,
        ],
        Date.parse('2026-12-31T10:00:00Z')
      )
      if (recentOpts === 'help') throw new Error('unexpected help')
      const recentRes = collectSessions(recentOpts)
      expect(recentRes.sessions.some(s => s.sessionId === 'session-old-ts')).toBe(
        false
      )
      const dupMatches = recentRes.sessions.filter(
        s => s.sessionId === 'session-dup'
      )
      expect(dupMatches.length).toBe(1)
      expect(dupMatches[0]?.totalUserTurns).toBe(3)

      // Out-of-order timestamps preserve max updatedAt; fallback filenames across projects do not collide
      writeJsonl(join(claudeDir, '-workspace-my-app', 'session-ooo.jsonl'), [
        {
          type: 'user',
          cwd: '/workspace/my-app',
          sessionId: 'session-ooo',
          timestamp: '2026-12-30T00:00:00Z',
          message: { role: 'user', content: 'recent turn 1' },
        },
        {
          type: 'user',
          cwd: '/workspace/my-app',
          sessionId: 'session-ooo',
          timestamp: '2026-06-01T00:00:00Z',
          message: { role: 'user', content: 'replayed old turn 2' },
        },
      ])
      writeJsonl(join(claudeDir, '-ws-a', 'rollout.jsonl'), [
        {
          type: 'user',
          cwd: '/ws/a',
          timestamp: '2026-12-30T01:00:00Z',
          message: { role: 'user', content: 'project a turn 1' },
        },
        {
          type: 'user',
          cwd: '/ws/a',
          timestamp: '2026-12-30T01:01:00Z',
          message: { role: 'user', content: 'project a turn 2' },
        },
      ])
      writeJsonl(join(claudeDir, '-ws-b', 'rollout.jsonl'), [
        {
          type: 'user',
          cwd: '/ws/b',
          timestamp: '2026-12-30T01:00:00Z',
          message: { role: 'user', content: 'project b turn 1' },
        },
        {
          type: 'user',
          cwd: '/ws/b',
          timestamp: '2026-12-30T01:01:00Z',
          message: { role: 'user', content: 'project b turn 2' },
        },
        {
          type: 'user',
          cwd: '/ws/b',
          timestamp: '2026-12-30T01:02:00Z',
          message: { role: 'user', content: 'project b turn 3' },
        },
      ])
      const allRecentOpts = parseArgs(
        [
          '--all-projects',
          '--since',
          '30d',
          '--hosts',
          'claude',
          '--claude-dir',
          claudeDir,
          '--codex-dir',
          codexDir,
          '--agy-dir',
          agyDir,
        ],
        Date.parse('2026-12-31T10:00:00Z')
      )
      if (allRecentOpts === 'help') throw new Error('unexpected help')
      const allRecentRes = collectSessions(allRecentOpts)
      expect(allRecentRes.sessions.some(s => s.sessionId === 'session-ooo')).toBe(
        true
      )
      const ooo = allRecentRes.sessions.find(s => s.sessionId === 'session-ooo')!
      expect(ooo.updatedAt).toBe('2026-12-30T00:00:00Z')
      expect(
        allRecentRes.sessions.filter(s => s.sessionId === 'rollout').length
      ).toBe(2)
    })
  })
})
