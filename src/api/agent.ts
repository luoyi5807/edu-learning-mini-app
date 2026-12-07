import { get, post, put, del, v1, getToken } from '@/utils/request'
import { BASE_URL } from '@/config/env'
import { API_READY } from '@/config/apiStatus'
import { MOCK_AGENT_SESSIONS, type AgentSession, type AgentRefItem, type AgentPostRef } from '@/types/agent'

const READY = API_READY.agent

/* ===================== 类型 ===================== */
export interface AgentMemoryCandidate { candidateId: string; content: string; reason?: string }
export interface AgentChatResult { sessionId: number; messageId: number; answer: string; refs: AgentRefItem[]; memoryCandidates?: AgentMemoryCandidate[]; intent?: string }
export interface AgentTaskBrief { taskType?: string; status?: string; progress?: number; outputJson?: string; errorMsg?: string }
export interface AgentMessageRow { messageId: number; sessionId: number; role: string; content: string; contentType?: string; refsJson?: string; taskId?: number | null; resultJson?: string | null; task?: AgentTaskBrief | null; createTime?: string }
export interface AgentTaskRow { taskId: number; taskType: string; status: string; progress: number; outputJson?: string; errorMsg?: string }
export interface AgentSqlResult { answer: string; sql?: string; rows: any[]; rowCount?: number; error?: string }

/* ===================== 会话历史 ===================== */
function toTimeText(s?: string): string {
  if (!s) return ''
  const m = String(s).replace('T', ' ').match(/\d{4}-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})/)
  return m ? `${m[1]}-${m[2]} ${m[3]}:${m[4]}` : String(s)
}

/** 我的会话列表 GET /api/v1/agent/sessions */
export function listSessionsApi(pageNum = 1, pageSize = 20): Promise<{ rows: AgentSession[]; total: number }> {
  if (!READY) return Promise.resolve({ rows: MOCK_AGENT_SESSIONS.slice(), total: MOCK_AGENT_SESSIONS.length })
  return get(v1('/agent/sessions'), { pageNum, pageSize }).then((r: any) => {
    const rows: AgentSession[] = (r.rows || []).map((s: any) => ({
      sessionId: s.sessionId,
      title: s.title || '新对话',
      rounds: 0,
      scene: s.scene || 'chat',
      timeText: toTimeText(s.lastMessageTime || s.createTime)
    }))
    return { rows, total: r.total || rows.length }
  })
}

/** 某会话消息 GET /api/v1/agent/sessions/{id}/messages */
export function listMessagesApi(sessionId: number): Promise<AgentMessageRow[]> {
  if (!READY) return Promise.resolve([])
  return get(v1(`/agent/sessions/${sessionId}/messages`)).then((r: any) => r.rows || [])
}

/** 新建会话 POST /api/v1/agent/sessions */
export function createSessionApi(title?: string): Promise<number> {
  if (!READY) return Promise.resolve(0)
  return post(v1('/agent/sessions'), { title }).then((r: any) => r?.session?.sessionId || 0)
}

/* ===================== 问答 ===================== */
/** 课程 RAG 同步问答 POST /api/v1/agent/chat（可带 imageUrls 图片提问） */
export function agentChat(body: { sessionId?: number; question: string; courseId?: number; imageUrls?: string[] }): Promise<AgentChatResult> {
  if (!READY) return Promise.resolve({ sessionId: body.sessionId || 0, messageId: 0, answer: '（智能体未接入）这是本地占位回答。', refs: [] })
  return post(v1('/agent/chat'), body, { showError: false }).then((r: any) => ({
    sessionId: r.sessionId,
    messageId: r.messageId,
    answer: r.answer || '',
    refs: Array.isArray(r.refs) ? r.refs : [],
    memoryCandidates: Array.isArray(r.memoryCandidates) ? r.memoryCandidates : undefined,
    intent: r.intent
  }))
}

/** 流式问答提交（结果经 WS 推送）POST /api/v1/agent/chat/stream */
export function agentChatStream(body: { sessionId?: number; question: string; courseId?: number; imageUrls?: string[] }): Promise<{ requestId: string; sessionId: number }> {
  return post(v1('/agent/chat/stream'), body, { showError: false }).then((r: any) => ({ requestId: r.requestId, sessionId: r.sessionId }))
}

/** 社区帖子问答 POST /api/v1/agent/community/ask（传 postId 时限定总结该帖，否则全站 RAG） */
export function communityAskApi(body: { sessionId?: number; question: string; postId?: number }): Promise<{ sessionId: number; messageId: number; answer: string; refs: AgentPostRef[] }> {
  if (!READY) return Promise.resolve({ sessionId: body.sessionId || 0, messageId: 0, answer: '（智能体未接入）', refs: [] })
  return post(v1('/agent/community/ask'), body, { showError: false }).then((r: any) => ({
    sessionId: r.sessionId, messageId: r.messageId, answer: r.answer || '',
    refs: Array.isArray(r.refs) ? r.refs : []
  }))
}

/* ===================== 异步任务：视频总结 / PPT ===================== */
export function videoSummaryApi(videoId: number): Promise<number> {
  return post(v1('/agent/video/summary'), { videoId }).then((r: any) => r.taskId)
}
export function pptGenerateApi(topic: string, pages = 6): Promise<number> {
  return post(v1('/agent/ppt/generate'), { topic, pages }).then((r: any) => r.taskId)
}
export function getTaskApi(taskId: number): Promise<AgentTaskRow> {
  return get(v1(`/agent/tasks/${taskId}`)).then((r: any) => r.task)
}

/** 轮询任务直到 SUCCESS/FAILED（后端 progress/status 落库） */
export function pollTask(taskId: number, opts?: { interval?: number; timeout?: number; onProgress?: (t: AgentTaskRow) => void }): Promise<AgentTaskRow> {
  const interval = opts?.interval || 2000
  const timeout = opts?.timeout || 180000
  const start = Date.now()
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const task = await getTaskApi(taskId)
        if (opts?.onProgress) opts.onProgress(task)
        if (task.status === 'SUCCESS' || task.status === 'FAILED') return resolve(task)
        if (Date.now() - start > timeout) return reject(new Error('任务超时'))
        setTimeout(tick, interval)
      } catch (e) { reject(e) }
    }
    tick()
  })
}

/* ===================== SQL 问答（自然语言查数据）===================== */
export function sqlAskApi(question: string, sessionId?: number): Promise<AgentSqlResult> {
  return post(v1('/agent/sql/ask'), { question, sessionId }, { showError: false }).then((r: any) => ({
    answer: r.answer || '', sql: r.sql, rows: Array.isArray(r.rows) ? r.rows : [], rowCount: r.rowCount, error: r.error
  }))
}

/* ===================== 执行型智能体 /agent/act ===================== */
/** act 来源卡：课程来源 {course,chapter} 或 社区来源 {postId,postTitle,category,excerpt}，按存在字段渲染 */
export type AgentActRef = AgentRefItem | AgentPostRef
/** 单步执行记录 learning_agent_step（RUNNING 期间逐步落库，args/observation 为 JSON 字符串） */
export interface AgentActStep {
  seq: number
  stepType: 'thought' | 'tool' | 'observation' | 'final' | string
  toolName?: string | null
  argsJson?: string | null
  observationJson?: string | null
  status?: 'ok' | 'error' | string | null
  errorCode?: string | null
  elapsedMs?: number | null
}
/** POST /agent/act 提交返回 */
export interface AgentActSubmit { taskId: number; status: string; sessionId: number; idempotent: boolean }
/** GET /agent/act/{taskId} 轮询返回（含 task 联查与 outputJson 展开的元信息） */
export interface AgentActDetail {
  task: AgentTaskRow
  steps: AgentActStep[]
  currentStep: string
  progress: number
  answer: string | null
  refs: AgentActRef[]
  rounds?: number
  maxSteps?: number
  toolCallCount?: number
  truncated?: boolean
  stepCount?: number
  intent?: string
  memoryCandidates?: AgentMemoryCandidate[]
  degraded?: boolean
  degradeReason?: string
  errorCode?: string
}

/** 提交执行目标：goal 1–500 字，maxSteps 默认 8（服务端夹到 1–10），可选幂等键 */
export function submitActApi(body: { goal: string; sessionId?: number; maxSteps?: number; idempotencyKey?: string }): Promise<AgentActSubmit> {
  return post(v1('/agent/act'), body, { showError: false }).then((r: any) => ({
    taskId: r.taskId,
    status: r.status || 'PENDING',
    sessionId: r.sessionId,
    idempotent: !!r.idempotent
  }))
}

/** 查询执行状态与步骤（面向 act 页，含 answer/currentStep/refs） */
export function getActDetailApi(taskId: number): Promise<AgentActDetail> {
  return get(v1(`/agent/act/${taskId}`)).then((r: any) => ({
    task: r.task,
    steps: Array.isArray(r.steps) ? r.steps : [],
    currentStep: r.currentStep || '',
    progress: typeof r.progress === 'number' ? r.progress : ((r.task && r.task.progress) || 0),
    answer: r.answer == null ? null : r.answer,
    refs: Array.isArray(r.refs) ? r.refs : [],
    rounds: r.rounds,
    maxSteps: r.maxSteps,
    toolCallCount: r.toolCallCount,
    truncated: r.truncated,
    stepCount: r.stepCount,
    intent: r.intent,
    memoryCandidates: Array.isArray(r.memoryCandidates) ? r.memoryCandidates : undefined,
    degraded: r.degraded,
    degradeReason: r.degradeReason,
    errorCode: r.errorCode
  }))
}

/** 取消任务（长任务「停止」按钮）：仅当前用户 PENDING/RUNNING 生效，已结束返回 canceled=false */
export function cancelTaskApi(taskId: number): Promise<{ canceled: boolean; status: string }> {
  return post(v1(`/agent/tasks/${taskId}/cancel`), {}, { showError: false }).then((r: any) => ({
    canceled: !!r.canceled,
    status: r.status || ''
  }))
}

/** 轮询 act 任务直到终态（SUCCESS/FAILED/CANCELED）；每轮回调进度与已完成步骤，建议 2–5s 一次 */
export function pollAct(taskId: number, opts?: { interval?: number; timeout?: number; onStep?: (d: AgentActDetail) => void }): Promise<AgentActDetail> {
  const interval = opts?.interval || 2500
  const timeout = opts?.timeout || 320000
  const start = Date.now()
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const detail = await getActDetailApi(taskId)
        if (opts?.onStep) opts.onStep(detail)
        const st = detail.task && detail.task.status
        if (st === 'SUCCESS' || st === 'FAILED' || st === 'CANCELED') return resolve(detail)
        if (Date.now() - start > timeout) return reject(new Error('任务超时'))
        setTimeout(tick, interval)
      } catch (e) { reject(e) }
    }
    tick()
  })
}

/* ===================== 长期记忆 CRUD ===================== */
export interface AgentMemoryRow { memoryId: number; content: string; source?: string; status?: string; createTime?: string; updateTime?: string }
export function listMemoriesApi(): Promise<AgentMemoryRow[]> {
  if (!READY) return Promise.resolve([])
  return get(v1('/agent/memories')).then((r: any) => r.rows || [])
}
export function addMemoryApi(content: string, source = 'app'): Promise<number> {
  return post(v1('/agent/memories'), { content, source }).then((r: any) => r?.memoryId || 0)
}
export function updateMemoryApi(memoryId: number, content: string): Promise<void> {
  return put(v1(`/agent/memories/${memoryId}`), { content }).then(() => undefined)
}
export function deleteMemoryApi(memoryId: number): Promise<void> {
  return del(v1(`/agent/memories/${memoryId}`)).then(() => undefined)
}

/* ===================== 会话重命名 / 删除 ===================== */
export function renameSessionApi(sessionId: number, title: string): Promise<void> {
  return put(v1(`/agent/sessions/${sessionId}`), { title }).then(() => undefined)
}
export function deleteSessionApi(sessionId: number): Promise<void> {
  return del(v1(`/agent/sessions/${sessionId}`)).then(() => undefined)
}

/* ===================== 视频字幕（异步任务）===================== */
export function videoSubtitleApi(videoId: number, force = false): Promise<number> {
  return post(v1('/agent/video/subtitle'), { videoId, force }).then((r: any) => r.taskId)
}

/* ===================== 聊天图片上传（multipart，非 agent 前缀）===================== */
export function uploadChatImage(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const token = getToken()
    uni.uploadFile({
      url: BASE_URL + v1('/upload/image'),
      filePath,
      name: 'file',
      header: token ? { Authorization: token.startsWith('Bearer ') ? token : 'Bearer ' + token } : {},
      success: (res: any) => {
        try {
          const d = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
          if (d && (d.code === 0 || d.code === 200)) resolve(d.url)
          else reject(new Error((d && d.msg) || '图片上传失败'))
        } catch (e) { reject(e) }
      },
      fail: reject
    })
  })
}

/** 解析消息 refsJson */
export function parseRefs(json?: string): AgentRefItem[] {
  if (!json) return []
  try { const a = JSON.parse(json); return Array.isArray(a) ? a : [] } catch { return [] }

}