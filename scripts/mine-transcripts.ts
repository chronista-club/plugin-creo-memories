#!/usr/bin/env bun
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'

export type HostName = 'claude' | 'codex' | 'antigravity'
export type SignalTag = 'correction' | 'prohibition' | 'preference'

export interface ExtractedTurn {
  timestamp?: string
  text: string
  prevAssistant?: string
  signals: SignalTag[]
  ack: boolean
}

export interface ExtractedSession {
  host: HostName
  sessionId: string
  projectRoot?: string
  projectName: string
  filePath: string
  startedAt?: string
  updatedAt: string
  totalUserTurns: number
  signalTurns: number
  turns: ExtractedTurn[]
}

export interface MineOptions {
  project?: string
  allProjects: boolean
  hosts: HostName[]
  sinceMs: number | null
  sinceLabel: string
  limit: number
  minTurns: number
  maxTurnChars: number
  signalsOnly: boolean
  includeSubagents: boolean
  claudeDir: string
  codexDir: string
  agyDir: string
  format: 'markdown' | 'json'
  out?: string
}

export interface MineStats {
  scannedFiles: number
  matchedSessions: number
  emittedSessions: number
  emittedTurns: number
  signalTurns: number
  byHost: Record<HostName, number>
}

export interface MineResult {
  generatedAt: string
  filters: {
    project: string | null
    hosts: HostName[]
    since: string
    limit: number
    minTurns: number
    maxTurnChars: number
    signalsOnly: boolean
    includeSubagents: boolean
  }
  stats: MineStats
  sessions: ExtractedSession[]
}

const DEFAULT_HOSTS: HostName[] = ['claude', 'codex', 'antigravity']
const PREV_ASSISTANT_MAX_CHARS = 240
const MAX_LINE_BYTES = 8 * 1024 * 1024
const READ_CHUNK_BYTES = 64 * 1024
const STRIP_XML_TAGS = [
  'system-reminder',
  'task-notification',
  'local-command-caveat',
  'local-command-stdout',
  'command-name',
  'command-message',
  'command-args',
  'environment_context',
  'permissions',
  'subagents',
  'INSTRUCTIONS',
  'ADDITIONAL_METADATA',
  'CONTEXT_SUMMARY',
] as const

const CODEX_SYNTHETIC_PREFIXES = [
  '# AGENTS.md',
  '<INSTRUCTIONS',
  '<environment_context',
  '<permissions',
  '<subagents',
] as const

const CORRECTION_JA =
  /違う|ちがう|そうじゃなく|ではなく|じゃなくて|いや[、,\s]|ダメ|だめ|直して|戻して|やり直し/
const CORRECTION_JA_STILL_TAIL = /だめ|ダメ|変わら|直って/
const CORRECTION_EN =
  /\b(?:not that|instead of|that's wrong|you missed|revert that|still broken)\b/i
const CORRECTION_EN_HEAD = /^\s*(?:no,|wait,|actually,)/i

const PROHIBITION_JA =
  /しないで|やめて|禁止|使わないで|触らないで|消さないで|勝手に|入れないで|書かないで/
const PROHIBITION_EN = /\b(?:don't|do not|never|avoid|stop doing)\b/i

const PREFERENCE_JA =
  /にして|がいい|の方がいい|統一|基本は|いつも|必ず|ルール|方針|優先/
const PREFERENCE_EN =
  /\b(?:prefer|always|by default|convention|rule is|make sure to)\b/i

const BARE_ACK_RE =
  /^(?:ok|okay|go|yes|yep|yeah|no|nope|y|n|lgtm|sure|thanks|thx|はい|いいえ|了解|おけ|オッケー|お願い|お願いします|よろしく|続けよう|進めて|次|[0-9０-９]{1,2})[.!！。、]*$/i

const BARE_SLASH_CMD_RE = /^\s*\/[a-z][a-z0-9_-]*(?:\s+\S+)?\s*$/i
const VP_WIRE_LINE_RE = /^\s*(?:(?:📨|📬)\s*wire[:：]|\[VP wire\]).*$/gm
const VP_WIRE_BLOCK_RE =
  /^📨\s*wire\s*[（(]message_id=[A-Za-z0-9_-]+[）)]\s*[—–-]\s*受領時に\s*ack\s*済み/i
const VP_DELEGATION_BLOCK_RE =
  /^\[委譲\s+dlg-[A-Za-z0-9_-]+(?:\s*→\s*[^\]]+)?\]\s*[^\n]+(?:からタスクを委譲されました:|に委譲したタスク)/i
const VP_TASK_NUDGE_RE = /^root\s*から\s*task\s*が届いています。/
const VP_HANDOFF_RE = /^\s*#\s*VP\s+handoff\b/i
const AGENTS_MD_LINE_RE = /^\s*#\s*AGENTS\.md instructions\b.*$/gim

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validIso(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined
  return Number.isNaN(Date.parse(raw)) ? undefined : raw
}

export function normalizeProjectRoot(rawPath: string): string {
  let cleaned = rawPath.trim().replace(/\\/g, '/').replace(/\/+$/, '')
  if (!cleaned) return ''
  const vpIdx = cleaned.indexOf('/.vp/lanes/')
  if (vpIdx >= 0) cleaned = cleaned.slice(0, vpIdx)
  const wtMatch = /^(.+?)-wt\/[^/]+(?:\/.*)?$/.exec(cleaned)
  if (wtMatch?.[1]) cleaned = wtMatch[1]
  return cleaned
}

export function matchesProject(
  cwd: string | undefined,
  normalizedTarget: string,
  projectHint?: string
): boolean {
  if (cwd) {
    const normCwd = normalizeProjectRoot(cwd)
    if (normCwd) {
      return (
        normCwd === normalizedTarget ||
        normCwd.startsWith(`${normalizedTarget}/`)
      )
    }
  }
  if (projectHint) {
    const hint = projectHint.trim()
    if (hint && hint === basename(normalizedTarget)) return true
  }
  return false
}

export function redactSecrets(text: string): string {
  return text
    .replace(/(?<![A-Za-z0-9])creo_[A-Za-z0-9_-]{16,}/g, 'creo_[REDACTED]')
    .replace(/(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]{16,}/g, 'sk-[REDACTED]')
    .replace(
      /(?<![A-Za-z0-9])(?:(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/g,
      '[REDACTED_GH_TOKEN]'
    )
    .replace(
      /(?<![A-Za-z0-9])(?:xox[a-z]|xapp)-[A-Za-z0-9-]{16,}/g,
      '[REDACTED_SLACK_TOKEN]'
    )
    .replace(
      /(?<![A-Za-z0-9])eyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/g,
      '[REDACTED_JWT]'
    )
    .replace(
      /(?<![A-Za-z0-9])AIza[A-Za-z0-9_-]{30,}/g,
      '[REDACTED_GOOGLE_KEY]'
    )
    .replace(
      /(?<![A-Za-z0-9])AQ\.[A-Za-z0-9_-]{30,}/g,
      '[REDACTED_GOOGLE_KEY]'
    )
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{20,}/gi, 'Bearer [REDACTED]')
}

// Single-pass linear XML block stripper using ASCII case-insensitive literal regexes
// (avoids quadratic rescanning on unclosed tags and UTF-16 offset shifts from toLowerCase on chars like 'İ').
function stripXmlTag(text: string, tag: string): string {
  const openRe = new RegExp(`<${tag}(?=[\\s>])`, 'gi')
  const closeRe = new RegExp(`</${tag}(?=[\\s>])`, 'gi')
  let out = ''
  let pos = 0
  while (pos < text.length) {
    openRe.lastIndex = pos
    const open = openRe.exec(text)
    if (!open) {
      out += text.slice(pos)
      break
    }
    const openEnd = text.indexOf('>', open.index + open[0].length)
    if (openEnd < 0) {
      out += text.slice(pos)
      break
    }
    closeRe.lastIndex = openEnd + 1
    const close = closeRe.exec(text)
    if (!close) {
      out += text.slice(pos)
      break
    }
    const closeEnd = text.indexOf('>', close.index + close[0].length)
    if (closeEnd < 0) {
      out += text.slice(pos)
      break
    }
    out += text.slice(pos, open.index)
    pos = closeEnd + 1
  }
  return out
}

function collapseLongCodeBlocks(text: string): string {
  return text.replace(
    /```[^\n]*\n([\s\S]*?)```/g,
    (full, body: string) => {
      const lines = body.replace(/\n$/, '').split('\n')
      return lines.length > 10 ? '```\n[code block omitted]\n```' : full
    }
  )
}

export function cleanUserText(raw: string): string {
  let text = raw.replace(/\r\n/g, '\n')
  for (const tag of STRIP_XML_TAGS) {
    text = stripXmlTag(text, tag)
  }
  text = text.replace(VP_WIRE_LINE_RE, '')
  text = text.replace(AGENTS_MD_LINE_RE, '')
  text = collapseLongCodeBlocks(text)
  text = text.replace(/\n{3,}/g, '\n\n').trim()
  if (!text) return ''
  if (BARE_SLASH_CMD_RE.test(text)) return ''
  if (VP_HANDOFF_RE.test(text) && text.split('\n').length <= 3) return ''
  if (VP_WIRE_BLOCK_RE.test(text)) return ''
  if (VP_DELEGATION_BLOCK_RE.test(text)) return ''
  if (
    VP_TASK_NUDGE_RE.test(text) &&
    text.includes('mcp__vantage-point__wire_recv') &&
    text.split('\n').length <= 3
  ) {
    return ''
  }
  return redactSecrets(text)
}

export function clipText(
  text: string,
  maxChars: number,
  fromTail = false
): string {
  if (maxChars <= 0 || text.length <= maxChars) return text
  if (fromTail) return `…${text.slice(text.length - maxChars + 1)}`
  return `${text.slice(0, maxChars - 1)}…`
}

export function isTrivialAck(text: string): boolean {
  const trimmed = text.trim()
  return trimmed.length <= 12 && BARE_ACK_RE.test(trimmed)
}

export function detectSignals(text: string): SignalTag[] {
  const tags: SignalTag[] = []
  const hasStillCorrection = text.split('\n').some(line => {
    const idx = line.indexOf('まだ')
    return idx >= 0 && CORRECTION_JA_STILL_TAIL.test(line.slice(idx + 2))
  })
  if (
    CORRECTION_JA.test(text) ||
    hasStillCorrection ||
    CORRECTION_EN.test(text) ||
    CORRECTION_EN_HEAD.test(text)
  ) {
    tags.push('correction')
  }
  if (PROHIBITION_JA.test(text) || PROHIBITION_EN.test(text)) {
    tags.push('prohibition')
  }
  if (PREFERENCE_JA.test(text) || PREFERENCE_EN.test(text)) {
    tags.push('preference')
  }
  return tags
}

export function parseSince(spec: string, nowMs = Date.now()): number | null {
  const trimmed = spec.trim()
  if (!trimmed || trimmed.toLowerCase() === 'all') return null
  const rel = /^(\d+)([dh])$/i.exec(trimmed)
  if (rel) {
    const amount = Number.parseInt(rel[1] ?? '0', 10)
    const unit = (rel[2] ?? 'd').toLowerCase() === 'h' ? 3_600_000 : 86_400_000
    return nowMs - amount * unit
  }
  const parsed = Date.parse(trimmed)
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid --since value: ${spec} (expected Nd, Nh, ISO date, or all)`)
  }
  return parsed
}

function usage(): string {
  return [
    'Usage: bun scripts/mine-transcripts.ts [options]',
    '',
    'Options:',
    '  --project <path>        Filter to sessions matching project root (normalizes .vp/lanes and -wt)',
    '  --all-projects          Include sessions from all projects',
    '  --hosts <csv>           Comma-separated hosts: claude,codex,antigravity (default: all)',
    '  --since <Nd|Nh|ISO|all> Only scan files modified on/after cutoff (default: 30d)',
    '  --limit <N>             Max emitted sessions sorted newest first (default: 40)',
    '  --min-turns <N>         Minimum human turns per session (default: 2)',
    '  --max-turn-chars <N>    Max chars per human turn after cleaning (default: 600)',
    '  --signals-only          Emit only correction/prohibition/preference turns',
    '  --include-subagents     Include codex exec/subagent and 0-user antigravity logs',
    '  --claude-dir <path>     Override ~/.claude/projects',
    '  --codex-dir <path>      Override ~/.codex/sessions',
    '  --agy-dir <path>        Override ~/.gemini/antigravity-cli/brain',
    '  --format markdown|json  Output format (default: markdown)',
    '  --out <path>            Write output to file instead of stdout',
    '  -h, --help              Show this help',
  ].join('\n')
}

function parsePositiveInt(name: string, raw: string | undefined): number {
  if (!raw || !/^\d+$/.test(raw)) {
    throw new Error(`Invalid ${name} value: ${raw ?? ''}`)
  }
  return Number.parseInt(raw, 10)
}

export function parseArgs(
  argv: string[],
  nowMs = Date.now(),
  home = homedir()
): MineOptions | 'help' {
  const opts: MineOptions = {
    allProjects: false,
    hosts: [...DEFAULT_HOSTS],
    sinceMs: parseSince('30d', nowMs),
    sinceLabel: '30d',
    limit: 40,
    minTurns: 2,
    maxTurnChars: 600,
    signalsOnly: false,
    includeSubagents: false,
    claudeDir: join(home, '.claude', 'projects'),
    codexDir: join(home, '.codex', 'sessions'),
    agyDir: join(home, '.gemini', 'antigravity-cli', 'brain'),
    format: 'markdown',
  }

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    switch (arg) {
      case '-h':
      case '--help':
        return 'help'
      case '--project': {
        const val = argv[++i]
        if (!val) throw new Error('--project requires a path')
        opts.project = normalizeProjectRoot(resolve(val))
        break
      }
      case '--all-projects':
        opts.allProjects = true
        opts.project = undefined
        break
      case '--hosts': {
        const val = argv[++i]
        if (!val) throw new Error('--hosts requires a comma-separated list')
        const parsed = val
          .split(',')
          .map(s => s.trim().toLowerCase())
          .filter(Boolean)
        if (parsed.length === 0) throw new Error('--hosts cannot be empty')
        for (const h of parsed) {
          if (h !== 'claude' && h !== 'codex' && h !== 'antigravity') {
            throw new Error(`Unknown host: ${h}`)
          }
        }
        opts.hosts = [...new Set(parsed)] as HostName[]
        break
      }
      case '--since': {
        const val = argv[++i]
        if (!val) throw new Error('--since requires a value')
        opts.sinceLabel = val
        opts.sinceMs = parseSince(val, nowMs)
        break
      }
      case '--limit':
        opts.limit = parsePositiveInt('--limit', argv[++i])
        break
      case '--min-turns':
        opts.minTurns = parsePositiveInt('--min-turns', argv[++i])
        break
      case '--max-turn-chars':
        opts.maxTurnChars = parsePositiveInt('--max-turn-chars', argv[++i])
        break
      case '--signals-only':
        opts.signalsOnly = true
        break
      case '--include-subagents':
        opts.includeSubagents = true
        break
      case '--claude-dir': {
        const val = argv[++i]
        if (!val) throw new Error('--claude-dir requires a path')
        opts.claudeDir = val
        break
      }
      case '--codex-dir': {
        const val = argv[++i]
        if (!val) throw new Error('--codex-dir requires a path')
        opts.codexDir = val
        break
      }
      case '--agy-dir': {
        const val = argv[++i]
        if (!val) throw new Error('--agy-dir requires a path')
        opts.agyDir = val
        break
      }
      case '--format': {
        const val = argv[++i]
        if (val !== 'markdown' && val !== 'json') {
          throw new Error(`Invalid --format: ${val ?? ''} (expected markdown|json)`)
        }
        opts.format = val
        break
      }
      case '--out': {
        const val = argv[++i]
        if (!val) throw new Error('--out requires a path')
        opts.out = val
        break
      }
      default:
        throw new Error(`Unknown argument: ${arg}`)
    }
  }
  return opts
}

function forEachLineSync(
  filePath: string,
  onLine: (line: string) => boolean | undefined
): void {
  let fd: number
  try {
    fd = openSync(filePath, 'r')
  } catch {
    return
  }
  const buf = Buffer.allocUnsafe(READ_CHUNK_BYTES)
  let chunks: Buffer[] = []
  let lineBytes = 0
  let skippingOversized = false
  const emit = () => {
    if (!skippingOversized && lineBytes > 0) {
      const line =
        chunks.length === 1
          ? chunks[0]!.toString('utf8')
          : Buffer.concat(chunks, lineBytes).toString('utf8')
      chunks = []
      lineBytes = 0
      return onLine(line)
    }
    chunks = []
    lineBytes = 0
    skippingOversized = false
    return undefined
  }
  try {
    for (;;) {
      let bytesRead: number
      try {
        bytesRead = readSync(fd, buf, 0, READ_CHUNK_BYTES, null)
      } catch {
        break
      }
      if (bytesRead === 0) {
        emit()
        break
      }
      let start = 0
      while (start < bytesRead) {
        const nl = buf.indexOf(0x0a, start)
        const end = nl >= 0 && nl < bytesRead ? nl : bytesRead
        const sliceLen = end - start
        if (sliceLen > 0 && !skippingOversized) {
          if (lineBytes + sliceLen > MAX_LINE_BYTES) {
            chunks = []
            lineBytes = 0
            skippingOversized = true
          } else {
            chunks.push(Buffer.from(buf.subarray(start, end)))
            lineBytes += sliceLen
          }
        }
        if (nl >= 0 && nl < bytesRead) {
          if (emit() === false) return
          start = nl + 1
        } else {
          break
        }
      }
    }
  } finally {
    closeSync(fd)
  }
}

function safeReaddir(dir: string): string[] {
  try {
    return readdirSync(dir)
  } catch {
    return []
  }
}

function safeStat(
  path: string
): { isDir: boolean; mtimeMs: number; size: number } | null {
  try {
    const st = statSync(path)
    return { isDir: st.isDirectory(), mtimeMs: st.mtimeMs, size: st.size }
  } catch {
    return null
  }
}

function joinTextBlocks(
  content: unknown,
  allowedTypes: readonly string[]
): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts: string[] = []
  for (const block of content) {
    if (!isRecord(block)) continue
    if (typeof block.type !== 'string' || !allowedTypes.includes(block.type)) {
      continue
    }
    if (typeof block.text === 'string' && block.text.trim()) {
      parts.push(block.text)
    }
  }
  return parts.join('\n')
}

function assistantClip(raw: string): string | undefined {
  const cleaned = redactSecrets(raw.replace(/\s+/g, ' ').trim())
  if (!cleaned) return undefined
  return clipText(cleaned, PREV_ASSISTANT_MAX_CHARS, true)
}

function finalizeSession(
  host: HostName,
  sessionId: string,
  filePath: string,
  rawCwd: string | undefined,
  startedAt: string | undefined,
  updatedAt: string,
  allTurns: ExtractedTurn[],
  opts: MineOptions,
  projectHint?: string
): ExtractedSession | null {
  if (opts.project && !matchesProject(rawCwd, opts.project, projectHint)) {
    return null
  }
  if (opts.sinceMs !== null) {
    const updatedMs = Date.parse(updatedAt)
    if (!Number.isNaN(updatedMs) && updatedMs < opts.sinceMs) {
      return null
    }
  }
  if (allTurns.length < opts.minTurns) return null
  const turns = opts.signalsOnly
    ? allTurns.filter(t => t.signals.length > 0)
    : allTurns
  if (opts.signalsOnly && turns.length === 0) return null
  const projectRoot = rawCwd ? normalizeProjectRoot(rawCwd) : undefined
  const projectName = projectRoot
    ? basename(projectRoot)
    : projectHint?.trim() || 'unknown'
  const signalTurns = allTurns.filter(t => t.signals.length > 0).length
  return {
    host,
    sessionId,
    projectRoot,
    projectName,
    filePath,
    startedAt,
    updatedAt,
    totalUserTurns: allTurns.length,
    signalTurns,
    turns,
  }
}

function buildTurn(
  rawText: string,
  timestamp: string | undefined,
  prevAssistant: string | undefined,
  maxTurnChars: number
): ExtractedTurn | null {
  const cleaned = cleanUserText(rawText)
  if (!cleaned) return null
  const text = clipText(cleaned, maxTurnChars)
  const ack = isTrivialAck(cleaned)
  const signals = ack ? [] : detectSignals(cleaned)
  return {
    ...(timestamp ? { timestamp } : {}),
    text,
    ...(prevAssistant ? { prevAssistant } : {}),
    signals,
    ack,
  }
}

interface CollectedEntry {
  session: ExtractedSession
  hasEmbeddedSessionId: boolean
}

function parseClaudeSessionEntry(
  filePath: string,
  mtimeMs: number,
  opts: MineOptions
): CollectedEntry | null {
  let cwd: string | undefined
  let sessionId = basename(filePath, '.jsonl')
  let hasEmbeddedSessionId = false
  let startedAt: string | undefined
  let updatedAt = new Date(mtimeMs).toISOString()
  let updatedAtMs: number | null = null
  let lastAssistant: string | undefined
  const turns: ExtractedTurn[] = []

  forEachLineSync(filePath, line => {
    if (
      !line ||
      (!line.includes('"user"') && !line.includes('"assistant"'))
    ) {
      return
    }
    let obj: unknown
    try {
      obj = JSON.parse(line)
    } catch {
      return
    }
    if (!isRecord(obj)) return
    if (obj.isSidechain === true) return
    if (!cwd && typeof obj.cwd === 'string' && obj.cwd.trim()) cwd = obj.cwd
    if (typeof obj.sessionId === 'string' && obj.sessionId) {
      sessionId = obj.sessionId
      hasEmbeddedSessionId = true
    }
    const ts = validIso(obj.timestamp)
    if (ts) {
      const tsMs = Date.parse(ts)
      if (!startedAt) startedAt = ts
      if (updatedAtMs === null || tsMs > updatedAtMs) {
        updatedAtMs = tsMs
        updatedAt = ts
      }
    }

    const msg = isRecord(obj.message) ? obj.message : undefined
    if (obj.type === 'assistant' && msg) {
      const text = joinTextBlocks(msg.content, ['text'])
      const clipped = assistantClip(text)
      if (clipped) lastAssistant = clipped
      return
    }
    if (
      obj.type === 'user' &&
      obj.isMeta !== true &&
      obj.promptSource !== 'system' &&
      obj.turnOrigin !== 'host_synthetic' &&
      msg
    ) {
      const raw = joinTextBlocks(msg.content, ['text'])
      const turn = buildTurn(raw, ts, lastAssistant, opts.maxTurnChars)
      if (turn) {
        turns.push(turn)
        lastAssistant = undefined
      }
    }
  })

  const session = finalizeSession(
    'claude',
    sessionId,
    filePath,
    cwd,
    startedAt,
    updatedAt,
    turns,
    opts
  )
  return session ? { session, hasEmbeddedSessionId } : null
}

export function parseClaudeSessionFile(
  filePath: string,
  mtimeMs: number,
  opts: MineOptions
): ExtractedSession | null {
  return parseClaudeSessionEntry(filePath, mtimeMs, opts)?.session ?? null
}

function isCodexSubagentOrExec(payload: Record<string, unknown>): boolean {
  if (payload.originator === 'codex_exec') return true
  if (payload.source === 'exec') return true
  if (isRecord(payload.source) && 'subagent' in payload.source) return true
  return false
}

function parseCodexSessionEntry(
  filePath: string,
  mtimeMs: number,
  opts: MineOptions
): CollectedEntry | null {
  let cwd: string | undefined
  let sessionId = basename(filePath, '.jsonl')
  let hasEmbeddedSessionId = false
  let startedAt: string | undefined
  let updatedAt = new Date(mtimeMs).toISOString()
  let updatedAtMs: number | null = null
  let lastAssistant: string | undefined
  let skipFile = false
  const turns: ExtractedTurn[] = []

  forEachLineSync(filePath, line => {
    if (
      !line ||
      (!line.includes('"session_meta"') &&
        !line.includes('"response_item"') &&
        !line.includes('"turn_context"'))
    ) {
      return
    }
    let obj: unknown
    try {
      obj = JSON.parse(line)
    } catch {
      return
    }
    if (!isRecord(obj)) return
    const payload = isRecord(obj.payload) ? obj.payload : undefined
    if (!payload) return

    const ts = validIso(obj.timestamp)
    if (ts) {
      const tsMs = Date.parse(ts)
      if (!startedAt) startedAt = ts
      if (updatedAtMs === null || tsMs > updatedAtMs) {
        updatedAtMs = tsMs
        updatedAt = ts
      }
    }

    if (obj.type === 'session_meta') {
      if (!opts.includeSubagents && isCodexSubagentOrExec(payload)) {
        skipFile = true
        return false
      }
      if (typeof payload.session_id === 'string' && payload.session_id) {
        sessionId = payload.session_id
        hasEmbeddedSessionId = true
      } else if (typeof payload.id === 'string' && payload.id) {
        sessionId = payload.id
        hasEmbeddedSessionId = true
      }
      if (!cwd && typeof payload.cwd === 'string' && payload.cwd.trim()) {
        cwd = payload.cwd
      }
      return
    }

    if (obj.type === 'turn_context') {
      if (!cwd && typeof payload.cwd === 'string' && payload.cwd.trim()) {
        cwd = payload.cwd
      }
      return
    }

    if (obj.type === 'response_item' && payload.type === 'message') {
      if (payload.role === 'assistant') {
        const text = joinTextBlocks(payload.content, ['output_text', 'text'])
        const clipped = assistantClip(text)
        if (clipped) lastAssistant = clipped
      } else if (payload.role === 'user') {
        const blocks = Array.isArray(payload.content)
          ? payload.content
          : typeof payload.content === 'string'
            ? [{ type: 'text', text: payload.content }]
            : []
        const kept: string[] = []
        for (const block of blocks) {
          if (!isRecord(block)) continue
          if (block.type !== 'input_text' && block.type !== 'text') continue
          if (typeof block.text !== 'string') continue
          const head = block.text.trimStart()
          if (CODEX_SYNTHETIC_PREFIXES.some(prefix => head.startsWith(prefix))) {
            continue
          }
          if (head) kept.push(block.text)
        }
        const turn = buildTurn(
          kept.join('\n'),
          ts,
          lastAssistant,
          opts.maxTurnChars
        )
        if (turn) {
          turns.push(turn)
          lastAssistant = undefined
        }
      }
    }
  })

  if (skipFile) return null
  const session = finalizeSession(
    'codex',
    sessionId,
    filePath,
    cwd,
    startedAt,
    updatedAt,
    turns,
    opts
  )
  return session ? { session, hasEmbeddedSessionId } : null
}

export function parseCodexSessionFile(
  filePath: string,
  mtimeMs: number,
  opts: MineOptions
): ExtractedSession | null {
  return parseCodexSessionEntry(filePath, mtimeMs, opts)?.session ?? null
}

function extractAgyWorkspace(content: string): string | undefined {
  const cwdMatch = /Command Working Directory:\s*(\/[^\n]+)/.exec(content)
  if (cwdMatch?.[1]?.trim()) return cwdMatch[1].trim()
  const wsMatch = /Active Workspaces:\s*\n-\s*(\/[^\n]+)/.exec(content)
  if (wsMatch?.[1]?.trim()) return wsMatch[1].trim()
  return undefined
}

function extractAgyProjectHint(content: string): string | undefined {
  const dirMatch = /- Project dir:\s*`([^`/\n]+)`/.exec(content)
  if (dirMatch?.[1]?.trim()) return dirMatch[1].trim()
  const atlasMatch = /creo: project Atlas 候補 = ([^\s。/]+)/.exec(content)
  if (atlasMatch?.[1]?.trim()) return atlasMatch[1].trim()
  return undefined
}

function extractAgyUserText(content: string): string {
  const openTag = '<USER_REQUEST>'
  const closeTag = '</USER_REQUEST>'
  const segments: string[] = []
  let pos = 0
  while (pos < content.length) {
    const start = content.indexOf(openTag, pos)
    if (start < 0) break
    const bodyStart = start + openTag.length
    const end = content.indexOf(closeTag, bodyStart)
    if (end < 0) break
    segments.push(content.slice(bodyStart, end))
    pos = end + closeTag.length
  }
  return segments.length > 0 ? segments.join('\n\n') : content
}

export function parseAntigravitySessionDir(
  convDir: string,
  opts: MineOptions
): { session: ExtractedSession | null; scanned: boolean } {
  const logsDir = join(convDir, '.system_generated', 'logs')
  const fullPath = join(logsDir, 'transcript_full.jsonl')
  const compactPath = join(logsDir, 'transcript.jsonl')
  const fullStat = safeStat(fullPath)
  const compactStat = safeStat(compactPath)
  const picked =
    fullStat && !fullStat.isDir && fullStat.size > 0
      ? { path: fullPath, stat: fullStat }
      : compactStat && !compactStat.isDir && compactStat.size > 0
        ? { path: compactPath, stat: compactStat }
        : null
  if (!picked) return { session: null, scanned: false }

  if (opts.sinceMs !== null && picked.stat.mtimeMs < opts.sinceMs) {
    return { session: null, scanned: false }
  }

  const sessionId = basename(convDir)
  let cwd: string | undefined
  let projectHint: string | undefined
  let startedAt: string | undefined
  let updatedAt = new Date(picked.stat.mtimeMs).toISOString()
  let updatedAtMs: number | null = null
  let lastAssistant: string | undefined
  let explicitUserCount = 0
  const turns: ExtractedTurn[] = []

  forEachLineSync(picked.path, line => {
    if (
      !line ||
      (!line.includes('"USER_EXPLICIT"') &&
        !line.includes('"PLANNER_RESPONSE"') &&
        !line.includes('Active Workspaces:') &&
        !line.includes('Command Working Directory:') &&
        !line.includes('- Project dir:') &&
        !line.includes('creo: project Atlas 候補 ='))
    ) {
      return
    }
    let obj: unknown
    try {
      obj = JSON.parse(line)
    } catch {
      return
    }
    if (!isRecord(obj)) return
    const content = typeof obj.content === 'string' ? obj.content : ''
    if (
      content &&
      (obj.source === 'SYSTEM_SDK' || obj.source === 'SYSTEM') &&
      obj.type === 'SYSTEM_MESSAGE'
    ) {
      if (!cwd) cwd = extractAgyWorkspace(content)
      if (!projectHint) projectHint = extractAgyProjectHint(content)
    }
    const ts = validIso(obj.created_at)
    if (ts) {
      const tsMs = Date.parse(ts)
      if (!startedAt) startedAt = ts
      if (updatedAtMs === null || tsMs > updatedAtMs) {
        updatedAtMs = tsMs
        updatedAt = ts
      }
    }
    if (obj.source === 'MODEL' && obj.type === 'PLANNER_RESPONSE' && content) {
      const clipped = assistantClip(content)
      if (clipped) lastAssistant = clipped
      return
    }
    if (obj.source === 'USER_EXPLICIT' && obj.type === 'USER_INPUT' && content) {
      explicitUserCount++
      const turn = buildTurn(
        extractAgyUserText(content),
        ts,
        lastAssistant,
        opts.maxTurnChars
      )
      if (turn) {
        turns.push(turn)
        lastAssistant = undefined
      }
    }
  })

  if (!opts.includeSubagents && explicitUserCount === 0) {
    return { session: null, scanned: true }
  }

  return {
    scanned: true,
    session: finalizeSession(
      'antigravity',
      sessionId,
      picked.path,
      cwd,
      startedAt,
      updatedAt,
      turns,
      opts,
      projectHint
    ),
  }
}

function walkCodexJsonls(
  dir: string,
  acc: string[] = [],
  visited = new Set<string>()
): string[] {
  let real: string
  try {
    real = realpathSync(dir)
  } catch {
    return acc
  }
  if (visited.has(real)) return acc
  visited.add(real)
  for (const entry of safeReaddir(dir)) {
    const p = join(dir, entry)
    const st = safeStat(p)
    if (!st) continue
    if (st.isDir) walkCodexJsonls(p, acc, visited)
    else if (entry.endsWith('.jsonl')) acc.push(p)
  }
  return acc
}

export function collectSessions(
  opts: MineOptions,
  nowMs = Date.now()
): MineResult {
  let scannedFiles = 0
  const matched: CollectedEntry[] = []

  if (opts.hosts.includes('claude')) {
    for (const projEntry of safeReaddir(opts.claudeDir)) {
      const projDir = join(opts.claudeDir, projEntry)
      const dst = safeStat(projDir)
      if (!dst || !dst.isDir) continue
      for (const file of safeReaddir(projDir)) {
        if (!file.endsWith('.jsonl')) continue
        const p = join(projDir, file)
        const fst = safeStat(p)
        if (!fst || fst.isDir) continue
        if (opts.sinceMs !== null && fst.mtimeMs < opts.sinceMs) continue
        scannedFiles++
        const entry = parseClaudeSessionEntry(p, fst.mtimeMs, opts)
        if (entry) matched.push(entry)
      }
    }
  }

  if (opts.hosts.includes('codex')) {
    for (const p of walkCodexJsonls(opts.codexDir)) {
      const fst = safeStat(p)
      if (!fst || fst.isDir) continue
      if (opts.sinceMs !== null && fst.mtimeMs < opts.sinceMs) continue
      scannedFiles++
      const entry = parseCodexSessionEntry(p, fst.mtimeMs, opts)
      if (entry) matched.push(entry)
    }
  }

  if (opts.hosts.includes('antigravity')) {
    for (const convEntry of safeReaddir(opts.agyDir)) {
      const convDir = join(opts.agyDir, convEntry)
      const dst = safeStat(convDir)
      if (!dst || !dst.isDir) continue
      const { session, scanned } = parseAntigravitySessionDir(convDir, opts)
      if (scanned) scannedFiles++
      if (session) matched.push({ session, hasEmbeddedSessionId: true })
    }
  }

  const deduped = new Map<string, CollectedEntry>()
  for (const entry of matched) {
    const s = entry.session
    const key = entry.hasEmbeddedSessionId
      ? `${s.host}:${s.sessionId}`
      : `${s.host}:file:${s.filePath}`
    const prev = deduped.get(key)?.session
    if (
      !prev ||
      s.totalUserTurns > prev.totalUserTurns ||
      (s.totalUserTurns === prev.totalUserTurns &&
        (Date.parse(s.updatedAt) > Date.parse(prev.updatedAt) ||
          (Date.parse(s.updatedAt) === Date.parse(prev.updatedAt) &&
            (s.signalTurns > prev.signalTurns ||
              (s.signalTurns === prev.signalTurns &&
                s.filePath < prev.filePath)))))
    ) {
      deduped.set(key, entry)
    }
  }
  const uniqueMatched = [...deduped.values()].map(e => e.session)
  uniqueMatched.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
  const sessions = opts.limit > 0 ? uniqueMatched.slice(0, opts.limit) : uniqueMatched
  const byHost: Record<HostName, number> = {
    claude: 0,
    codex: 0,
    antigravity: 0,
  }
  let emittedTurns = 0
  let signalTurns = 0
  for (const s of sessions) {
    byHost[s.host]++
    emittedTurns += s.turns.length
    signalTurns += s.turns.filter(t => t.signals.length > 0).length
  }

  return {
    generatedAt: new Date(nowMs).toISOString(),
    filters: {
      project: opts.project ?? null,
      hosts: opts.hosts,
      since: opts.sinceLabel,
      limit: opts.limit,
      minTurns: opts.minTurns,
      maxTurnChars: opts.maxTurnChars,
      signalsOnly: opts.signalsOnly,
      includeSubagents: opts.includeSubagents,
    },
    stats: {
      scannedFiles,
      matchedSessions: uniqueMatched.length,
      emittedSessions: sessions.length,
      emittedTurns,
      signalTurns,
      byHost,
    },
    sessions,
  }
}

export function formatMarkdown(result: MineResult): string {
  const { stats, filters } = result
  const lines: string[] = [
    '# Transcript Mining Extract',
    '',
    `- generatedAt: ${result.generatedAt}`,
    `- project: ${filters.project ?? '(all)'}`,
    `- hosts: ${filters.hosts.join(', ')}`,
    `- since: ${filters.since} (limit=${filters.limit}, minTurns=${filters.minTurns}, signalsOnly=${filters.signalsOnly})`,
    `- scannedFiles: ${stats.scannedFiles} | matchedSessions: ${stats.matchedSessions} | emittedSessions: ${stats.emittedSessions} | emittedTurns: ${stats.emittedTurns} | signalTurns: ${stats.signalTurns}`,
    `- byHost: claude=${stats.byHost.claude}, codex=${stats.byHost.codex}, antigravity=${stats.byHost.antigravity}`,
    '',
  ]

  for (const s of result.sessions) {
    const date = s.updatedAt.slice(0, 10)
    const shortId = s.sessionId.slice(0, 12)
    lines.push(
      `## [${s.host}] ${date} · ${s.projectName} · session=${shortId} (turns=${s.turns.length}/${s.totalUserTurns}, signals=${s.signalTurns})`
    )
    lines.push('')
    s.turns.forEach((t, idx) => {
      const badge = t.signals.length > 0 ? ` [${t.signals.join(',')}]` : ''
      const ts = t.timestamp ? ` (${t.timestamp.slice(0, 16)})` : ''
      lines.push(`### ${idx + 1}.${badge}${ts}`)
      if (t.prevAssistant) {
        lines.push(`> prev: ${t.prevAssistant}`)
      }
      lines.push(t.text)
      lines.push('')
    })
  }
  return `${lines.join('\n').trimEnd()}\n`
}

export function main(argv = process.argv.slice(2)): number {
  let opts: MineOptions | 'help'
  try {
    opts = parseArgs(argv)
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err))
    console.error('Run with --help for usage.')
    return 2
  }
  if (opts === 'help') {
    console.log(usage())
    return 0
  }
  const result = collectSessions(opts)
  const output =
    opts.format === 'json'
      ? `${JSON.stringify(result, null, 2)}\n`
      : formatMarkdown(result)
  if (opts.out) {
    mkdirSync(dirname(resolve(opts.out)), { recursive: true })
    writeFileSync(opts.out, output, 'utf8')
    console.error(
      `wrote ${opts.out} (${result.stats.emittedSessions} sessions, ${result.stats.emittedTurns} turns, ${result.stats.signalTurns} signals)`
    )
  } else {
    process.stdout.write(output)
  }
  return 0
}

if (import.meta.main) {
  process.exit(main())
}
