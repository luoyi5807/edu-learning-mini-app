<template>
  <view class="assistant-page" :class="themeClass">
    <!-- 顶部栏：菜单开抽屉 · 阿星头像/名称/副标题 · 关闭 -->
    <view class="nav-bar" :style="{ paddingTop: statusBarHeight + 'px' }">
      <view class="nav-inner" :style="{ minHeight: navContentHeight + 'px' }">
        <view class="nav-back" @tap="goBack"><text class="back-icon">←</text></view>
        <view class="nav-menu" @tap="drawerVisible = true"><text class="menu-icon">☰</text></view>
        <view class="nav-brand">
          <view class="nav-avatar"><image class="nav-avatar-img" src="/static/agent-avatar.png" mode="aspectFill" /></view>
          <view class="nav-brand-text">
            <text class="nav-name">阿星</text>
            <text class="nav-sub">学习不迷路，阿星来帮助</text>
          </view>
        </view>
        <view class="nav-close" @tap="goBack"><text class="nav-close-icon">✕</text></view>
      </view>
    </view>

    <!-- 主体：无消息→空状态；有消息→对话流（图7 摘要卡 / 图8 PPT 卡） -->
    <scroll-view class="agent-body" scroll-y :show-scrollbar="false" :scroll-into-view="scrollIntoId" scroll-with-animation>
      <view class="empty" v-if="!hasMessages">
        <text class="empty-title">试试这样问</text>
        <view class="sug-list">
          <view class="sug-card" v-for="s in suggestions" :key="s.text" @tap="useSuggestion(s)">
            <view class="sug-icon" :class="'sug-icon-' + s.tone"><text class="sug-icon-emoji">{{ s.icon }}</text></view>
            <text class="sug-text">{{ s.text }}</text>
            <text class="sug-add">⊕</text>
          </view>
        </view>
        <text class="empty-hint">点一下会填进输入框，阿星会自动判断用哪种能力。</text>
      </view>

      <view class="msg-list" v-else>
        <view class="msg" :class="m.role === 'user' ? 'msg-user' : 'msg-agent'" v-for="m in messages" :key="m.id">
          <!-- 用户气泡 -->
          <view v-if="m.role === 'user'" class="bubble-user">
            <text class="bubble-user-text" v-if="m.text">{{ m.text }}</text>
            <view class="bubble-imgs" v-if="m.images && m.images.length">
              <image class="bubble-img" v-for="(u, ui) in m.images" :key="ui" :src="u" mode="aspectFill" />
            </view>
          </view>
          <!-- 助手回答 -->
          <template v-else>
            <view class="answer-head">
              <text class="answer-by">按「{{ m.capabilityLabel }}」回答</text>
              <text v-if="intentMeta(m.intent).show" class="intent-tag" :class="'intent-' + intentMeta(m.intent).tone">{{ intentMeta(m.intent).label }}</text>
              <view class="answer-course" v-if="m.courseTitle" @tap="openCapabilityConfig">
                <text class="answer-course-text">{{ m.courseTitle }}</text>
                <text class="answer-course-caret">⌄</text>
              </view>
            </view>
            <AgentSummaryCard v-if="m.kind === 'summary' && m.summary" :summary="m.summary" />
            <AgentPptCard v-else-if="m.kind === 'ppt' && m.ppt" :ppt="m.ppt" @present="onPresent" @export="onExportPpt" />
            <AgentSqlCard v-else-if="m.kind === 'sql' && m.sql" :data="m.sql" />
            <AgentAnswerCard v-else-if="m.kind === 'answer' && m.answer" :data="m.answer" />
            <AgentActSteps v-else-if="m.kind === 'act' && m.act" :data="m.act" @cancel="onCancelAct(m)" />
            <view v-else class="bubble-agent">
              <text class="bubble-agent-text">{{ m.text }}</text><text class="bubble-caret" v-if="m.streaming">▍</text>
              <view class="ref-row" v-if="m.refs && m.refs.length">
                <text class="ref-chip" v-for="(rf, i) in m.refs" :key="i">{{ rf.course }}<text v-if="rf.chapter"> · {{ rf.chapter }}</text></text>
              </view>
            </view>
            <AgentMemoryCandidate v-if="m.memoryCandidates && m.memoryCandidates.length" :candidates="m.memoryCandidates" />
            <view class="action-row" v-if="m.actions && m.actions.length">
              <view class="action-chip" v-if="m.actions && m.actions.indexOf('regenerate') >= 0" @tap="onRegenerate(m)">
                <text class="action-chip-icon">↻</text><text class="action-chip-text">重新生成</text>
              </view>
              <view class="action-chip" v-if="m.actions && m.actions.indexOf('toPpt') >= 0" @tap="onMakePpt(m)">
                <text class="action-chip-icon">🗂</text><text class="action-chip-text">做成 PPT</text>
              </view>
              <view class="action-chip" v-if="m.actions && m.actions.indexOf('toForum') >= 0" @tap="onSendToForum(m)">
                <text class="action-chip-icon">👥</text><text class="action-chip-text">发到论坛</text>
              </view>
            </view>
          </template>
        </view>
        <view id="msg-bottom" class="bottom-anchor"></view>
      </view>
    </scroll-view>

    <!-- 底部输入栏 -->
    <view class="input-bar">
      <view class="input-card">
        <!-- 已选课程（点能力标签的 ⌄ 选好后只用于这条消息） -->
        <view class="ctx-row" v-if="selectedCourse">
          <text class="ctx-icon">🎯</text>
          <text class="ctx-text">课程：{{ selectedCourse.title }}</text>
          <text class="ctx-remove" @tap="selectedCourse = null">✕</text>
        </view>
        <!-- 已上传图片（点 ＋ 选图，缩略图带移除角标） -->
        <view class="attach-row" v-if="attachments.length">
          <view class="attach-item" v-for="(p, i) in attachments" :key="p">
            <image class="attach-img" :src="p" mode="aspectFill" />
            <view class="attach-remove" @tap="removeAttachment(i)"><text class="attach-remove-icon">✕</text></view>
          </view>
        </view>
        <input
          class="agent-input"
          v-model="inputText"
          :placeholder="placeholder"
          placeholder-class="agent-ph"
          confirm-type="send"
          @confirm="onSend"
        />
        <view class="tool-row">
          <view class="cap-plus" @tap="onPlus"><text class="cap-plus-icon">＋</text></view>
          <scroll-view class="cap-scroll" scroll-x :show-scrollbar="false">
            <view class="cap-track">
              <view
                v-for="c in capabilities"
                :key="c.key"
                class="cap-chip"
                :class="{ 'cap-chip-active': selectedCapability === c.key }"
                @tap="onChipTap(c.key)"
              >
                <text class="cap-chip-icon">{{ c.icon }}</text>
                <text class="cap-chip-label">{{ c.label }}</text>
                <text v-if="selectedCapability === c.key" class="cap-chip-caret">⌄</text>
                <text v-if="selectedCapability === c.key" class="cap-chip-remove" @tap.stop="clearCapability">✕</text>
              </view>
            </view>
          </scroll-view>
          <view class="send-btn" :class="{ 'send-btn-active': canSend }" @tap="onSend"><text class="send-icon">↑</text></view>
        </view>
      </view>
    </view>

    <AgentHistoryDrawer
      :visible="drawerVisible"
      :sessions="sessions"
      :current-id="currentId"
      :status-bar-height="statusBarHeight"
      @close="drawerVisible = false"
      @new-chat="onNewChat"
      @select="onSelect"
      @open-memory="onOpenMemory"
      @item-action="onSessionAction"
    />

    <AgentCourseSheet
      :visible="courseSheetVisible"
      :courses="courses"
      @close="courseSheetVisible = false"
      @select="onPickCourse"
    />

    <AgentMemorySheet :visible="memoryVisible" @close="memoryVisible = false" />
  </view>
</template>

<script setup lang="ts">
import { ref, computed, nextTick } from 'vue'
import { onLoad, onUnload } from '@dcloudio/uni-app'
import AgentHistoryDrawer from '@/components/AgentHistoryDrawer.vue'
import AgentCourseSheet from '@/components/AgentCourseSheet.vue'
import AgentSummaryCard from '@/components/AgentSummaryCard.vue'
import AgentPptCard from '@/components/AgentPptCard.vue'
import AgentSqlCard from '@/components/AgentSqlCard.vue'
import AgentAnswerCard from '@/components/AgentAnswerCard.vue'
import AgentActSteps from '@/components/AgentActSteps.vue'
import AgentMemorySheet from '@/components/AgentMemorySheet.vue'
import AgentMemoryCandidate from '@/components/AgentMemoryCandidate.vue'
import {
  MOCK_AGENT_SESSIONS, AGENT_CAPABILITIES, AGENT_SUGGESTIONS, AGENT_COURSES,
  capabilityLabel, intentMeta, makeUserMsg, makeSummaryMsg, makePptMsg, makeTextMsg, makeAnswerMsg,
  makeActMsg, makeActMock, actStepsFromRaw, pptFromOutput, safeParseJson,
  type AgentSuggestion, type AgentCourse, type AgentMessage, type AgentPptPayload, type AgentRefItem, type AgentActPayload, type AgentSession
} from '@/types/agent'
import { useAgentDeck } from '@/composables/useAgentDeck'
import { connectAgentSocket, onAgentEvent, isAgentSocketOpen } from '@/composables/useAgentSocket'
import { listSessionsApi, listMessagesApi, agentChat, agentChatStream, pptGenerateApi, pollTask, sqlAskApi, parseRefs, submitActApi, pollAct, cancelTaskApi, uploadChatImage, renameSessionApi, deleteSessionApi, type AgentActDetail } from '@/api/agent'
import { API_READY } from '@/config/apiStatus'
import { useTheme } from '@/composables/useTheme'

const { themeClass } = useTheme()
const { setDeck } = useAgentDeck()

const statusBarHeight = ref<number>(0)
const navContentHeight = ref<number>(44)
const sysInfo = uni.getSystemInfoSync()
statusBarHeight.value = sysInfo.statusBarHeight || 0
// #ifdef MP-WEIXIN
const menuButton = uni.getMenuButtonBoundingClientRect()
if (menuButton) {
  navContentHeight.value = (menuButton.top - statusBarHeight.value) * 2 + menuButton.height
}
// #endif

/* ===== 抽屉 ===== */
const drawerVisible = ref<boolean>(false)
const sessions = ref(MOCK_AGENT_SESSIONS.slice())
const currentId = ref<number>(1)
const currentSessionId = ref<number>(0)
const sending = ref<boolean>(false)

/** 拉取真实历史会话填充抽屉（后端未就绪时保持 mock） */
async function refreshSessions() {
  if (!API_READY.agent) return
  try {
    const { rows } = await listSessionsApi(1, 20)
    sessions.value = rows || []
  } catch (e) { /* 静默，保留当前 */ }
}
refreshSessions()
connectAgentSocket()

/* ===== WS 流式回调（同一时刻仅一条流，按 currentStream 路由）===== */
let currentStream: AgentMessage | null = null
let currentRequestId = ''
function wsEventMine(d: any): boolean {
  return !currentRequestId || !d || !d.requestId || d.requestId === currentRequestId
}
function onWsDelta(d: any) {
  if (!currentStream || !wsEventMine(d)) return
  currentStream.text = (currentStream.text || '') + ((d && d.content) || '')
  scrollToBottom()
}
function onWsDone(d: any) {
  if (!currentStream || !wsEventMine(d)) return
  currentStream.streaming = false
  if (d && typeof d.answer === 'string' && d.answer.length > (currentStream.text || '').length) currentStream.text = d.answer
  if (d && Array.isArray(d.refs)) currentStream.refs = d.refs
  if (d && d.intent) currentStream.intent = d.intent
  if (d && d.sessionId) { currentSessionId.value = d.sessionId; currentId.value = d.sessionId }
  currentStream = null
  currentRequestId = ''
  sending.value = false
  refreshSessions()
  scrollToBottom()
}
function onWsError(d: any) {
  if (!currentStream || !wsEventMine(d)) return
  currentStream.streaming = false
  if (!currentStream.text) currentStream.text = '（智能体服务暂不可用）'
  currentStream = null
  currentRequestId = ''
  sending.value = false
  uni.showToast({ title: (d && d.message) || '流式回答失败', icon: 'none' })
}
const offWs: Array<() => void> = [
  onAgentEvent('agent.delta', onWsDelta),
  onAgentEvent('agent.done', onWsDone),
  onAgentEvent('agent.error', onWsError)
]
onUnload(() => { offWs.forEach((f) => f()); currentStream = null })

/* ===== 输入与能力 ===== */
const capabilities = AGENT_CAPABILITIES
const suggestions = AGENT_SUGGESTIONS
const courses = AGENT_COURSES
const inputText = ref<string>('')
const selectedCapability = ref<string>('')
const attachments = ref<string[]>([])
const selectedCourse = ref<AgentCourse | null>(null)
const courseSheetVisible = ref<boolean>(false)
const memoryVisible = ref<boolean>(false)

/* ===== 对话流 ===== */
const messages = ref<AgentMessage[]>([])
const hasMessages = computed<boolean>(() => messages.value.length > 0)
const scrollIntoId = ref<string>('')

const placeholder = computed<string>(() => {
  if (selectedCourse.value) return `就《${selectedCourse.value.title}》提问…`
  return selectedCapability.value ? '可以补充要求，也可以直接发送' : '问课程、查数据、做 PPT…'
})
const canSend = computed<boolean>(() => !!inputText.value.trim() || !!selectedCapability.value || attachments.value.length > 0)

function clearCapability() { selectedCapability.value = ''; selectedCourse.value = null }
function openCapabilityConfig() { courseSheetVisible.value = true }

/* 点未选中标签=选中；点已选中标签=打开课程弹层（不依赖双击时间间隔，PC 模拟器也能稳定触发）；取消用标签上的 ✕ */
function onChipTap(key: string) {
  if (selectedCapability.value === key) {
    openCapabilityConfig()
  } else {
    selectedCapability.value = key
  }
}
function onPickCourse(c: AgentCourse) { selectedCourse.value = c; courseSheetVisible.value = false }
function useSuggestion(s: AgentSuggestion) {
  inputText.value = s.text
  if (s.capability) selectedCapability.value = s.capability
}
function onPlus() {
  const remain = 3 - attachments.value.length
  if (remain <= 0) { uni.showToast({ title: '最多 3 张图片', icon: 'none' }); return }
  uni.chooseImage({
    count: remain,
    sizeType: ['compressed'],
    success: (res: any) => {
      const files = (res && res.tempFiles) || []
      const paths = (res && res.tempFilePaths) || []
      let oversize = false
      paths.forEach((p: string, i: number) => {
        const size = files[i] && files[i].size
        if (size && size > 5 * 1024 * 1024) { oversize = true; return }
        if (attachments.value.length < 3) attachments.value.push(p)
      })
      if (oversize) uni.showToast({ title: '单张图片不超过 5MB', icon: 'none' })
    },
    fail: () => {}
  })
}
function removeAttachment(i: number) { attachments.value.splice(i, 1) }

/** 逐张上传本地临时图到 /api/v1/upload/image，返回 OSS 直链数组（后端只认 agent/chat/ 前缀） */
async function uploadImages(paths: string[]): Promise<string[]> {
  const urls: string[] = []
  for (const p of paths) {
    const u = await uploadChatImage(p)
    if (u) urls.push(u)
  }
  return urls
}

/* ===== 发送与回答（后端 AI 未接入前用本地 mock 生成卡片）===== */
const CAP_DEFAULT_TEXT: Record<string, string> = {
  summary: '帮我总结这门课的重点',
  ppt: '把这门课做成一份 PPT',
  video: '这条视频讲了什么？',
  qa: '这门课的重点是什么？',
  sql: '我最近 7 天学了多久？',
  act: '查我这周学习时长，再推荐接下来学什么'
}
/** 未手动选能力时，按问题关键词自动判断（团队约定：手动选了则严格用该能力） */
function detectCapability(t: string): string {
  const s = (t || '').toLowerCase()
  if (/ppt|幻灯片|演示|汇报/.test(s)) return 'ppt'
  if (/数据|统计|多久|多少|几天|时长|排行|学了/.test(s)) return 'sql'
  if (/视频|这条|影片|片段/.test(s)) return 'video'
  if (/总结|摘要|重点|梳理|大纲/.test(s)) return 'summary'
  return 'qa'
}
function replyCourse(): string { return selectedCourse.value?.title || '深入理解 Redis' }
function scrollToBottom() { scrollIntoId.value = ''; nextTick(() => { scrollIntoId.value = 'msg-bottom' }) }

/** 推入消息流并返回数组里的响应式代理：异步回调必须改代理而非 makeXxxMsg 的原始对象，否则视图不更新 */
function pushMsg(m: AgentMessage): AgentMessage {
  messages.value.push(m)
  return messages.value[messages.value.length - 1]
}

async function onSend() {
  if (!canSend.value || sending.value) return
  const manual = selectedCapability.value
  const rawInput = inputText.value.trim()
  const cap = manual || detectCapability(rawInput || '你好，阿星')
  const course = replyCourse()
  const pendingImgs = attachments.value.slice()
  const hasImgs = pendingImgs.length > 0
  const isImageCap = cap === 'qa' || cap === 'summary'
  // 仅课程问答/摘要允许「只发图不带文字」，此时问题留空由后端兜底默认问题
  const text = rawInput || (hasImgs && isImageCap ? '' : (manual ? CAP_DEFAULT_TEXT[manual] : '你好，阿星'))

  const userMsg = makeUserMsg(text)
  if (hasImgs) userMsg.images = pendingImgs.slice(0, 3)
  messages.value.push(userMsg)
  inputText.value = ''
  attachments.value = []
  scrollToBottom()

  // 后端未就绪：本地 mock 卡片
  if (!API_READY.agent) {
    if (cap === 'summary') messages.value.push(makeSummaryMsg(course))
    else if (cap === 'ppt') messages.value.push(makePptMsg(course))
    else if (cap === 'qa') messages.value.push(makeAnswerMsg(course))
    else if (cap === 'act') messages.value.push(makeActMock(course))
    else messages.value.push(makeTextMsg(capabilityLabel(cap), course, '（本地占位）后端智能体未接入。'))
    scrollToBottom()
    return
  }

  // PPT：异步任务轮询
  if (cap === 'ppt') { await runPpt(text, course); return }

  // SQL 查数：自然语言 → SELECT → 结果表
  if (cap === 'sql') { await runSql(text); return }

  // 执行任务：/agent/act function calling 循环，轮询步骤面板
  if (cap === 'act') { await runAct(text); return }

  // 视频总结：改由播放器页发起（那里有真实 video_id）
  if (cap === 'video') { uni.showToast({ title: '请在视频播放页点「阿星总结」', icon: 'none' }); return }

  // 课程问答 / 课程摘要：先上传图片（≤3），再 WS 流式优先，未连通则同步兜底
  const courseId = selectedCourse.value ? selectedCourse.value.courseId : undefined
  let imageUrls: string[] = []
  if (isImageCap && hasImgs) {
    if (pendingImgs.length > 3) { uni.showToast({ title: '最多上传 3 张图片', icon: 'none' }); return }
    try {
      uni.showLoading({ title: '图片上传中…', mask: true })
      imageUrls = await uploadImages(pendingImgs)
      uni.hideLoading()
    } catch (e: any) {
      uni.hideLoading()
      uni.showToast({ title: (e && (e.message || e.msg)) || '图片上传失败', icon: 'none' })
      return
    }
  }
  if (isAgentSocketOpen()) await sendStream(text, cap, courseId, imageUrls)
  else await sendSync(text, cap, courseId, undefined, imageUrls)
}

/** 流式 RAG 问答：先占位气泡，WS 增量填充 */
async function sendStream(text: string, cap: string, courseId?: number, imageUrls?: string[]) {
  const msg = makeTextMsg(capabilityLabel(cap), selectedCourse.value?.title || '', '')
  msg.streaming = true
  msg.reqCap = cap; msg.reqQuestion = text; msg.reqCourseId = courseId
  currentStream = pushMsg(msg)
  sending.value = true
  scrollToBottom()
  const guard = setTimeout(() => {
    if (currentStream === msg) {
      msg.streaming = false
      if (!msg.text) msg.text = '（回答超时，请稍后重试）'
      currentStream = null
      currentRequestId = ''
      sending.value = false
    }
  }, 60000)
  try {
    const res = await agentChatStream({ sessionId: currentSessionId.value || undefined, question: text, courseId, imageUrls })
    currentRequestId = res.requestId || ''
    currentSessionId.value = res.sessionId
    currentId.value = res.sessionId
    // 注意：不在这里 clearTimeout(guard)。提交成功只代表服务端已受理，
    // 若 WS 中途断开且 done 丢失，60s 后由 guard 收敛气泡并复位 sending，避免永久卡死。
  } catch (e) {
    clearTimeout(guard)
    if (currentStream === msg) { currentStream = null; currentRequestId = ''; sending.value = false }
    msg.streaming = false
    await sendSync(text, cap, courseId, msg, imageUrls)
  }
}

/** 同步 RAG 问答（WS 不可用或流式提交失败时兜底） */
async function sendSync(text: string, cap: string, courseId?: number, reuse?: AgentMessage, imageUrls?: string[]) {
  sending.value = true
  try {
    const res = await agentChat({ sessionId: currentSessionId.value || undefined, question: text, courseId, imageUrls })
    currentSessionId.value = res.sessionId
    currentId.value = res.sessionId
    const cands = res.memoryCandidates && res.memoryCandidates.length ? res.memoryCandidates : undefined
    if (reuse) { reuse.text = res.answer; reuse.refs = res.refs; if (res.intent) reuse.intent = res.intent; if (cands) reuse.memoryCandidates = cands }
    else {
      const m = makeTextMsg(capabilityLabel(cap), selectedCourse.value?.title || '', res.answer, res.refs)
      m.reqCap = cap; m.reqQuestion = text; m.reqCourseId = courseId
      if (res.intent) m.intent = res.intent
      if (cands) m.memoryCandidates = cands
      pushMsg(m)
    }
    refreshSessions()
  } catch (e: any) {
    const errText = (e && (e.msg || e.message)) || '智能体服务暂不可用'
    if (reuse) { if (!reuse.text) reuse.text = errText }
    else uni.showToast({ title: errText, icon: 'none' })
  } finally {
    sending.value = false
    scrollToBottom()
  }
}

/** PPT 生成：提交异步任务 + 轮询进度，成功后渲染可下载卡片 */
async function runPpt(text: string, course: string) {
  sending.value = true
  const topic = text && text !== CAP_DEFAULT_TEXT.ppt ? text : course
  const msg = pushMsg(makeTextMsg('生成PPT', course, '正在生成 PPT，请稍候…'))
  msg.reqCap = 'ppt'; msg.reqQuestion = text; msg.reqCourseTitle = course
  scrollToBottom()
  try {
    const taskId = await pptGenerateApi(topic, 6)
    const task = await pollTask(taskId, {
      interval: 2000,
      timeout: 180000,
      onProgress: (t) => { if (t.status === 'RUNNING') { msg.text = `正在生成 PPT… ${t.progress || 0}%`; scrollToBottom() } }
    })
    if (task.status === 'SUCCESS') {
      msg.kind = 'ppt'
      msg.ppt = pptFromOutput(safeParseJson(task.outputJson))
      msg.text = undefined
    } else {
      msg.text = 'PPT 生成失败：' + (task.errorMsg || '未知错误')
    }
  } catch (e: any) {
    msg.text = 'PPT 生成失败：' + ((e && (e.msg || e.message)) || '服务暂不可用')
  } finally {
    sending.value = false
    scrollToBottom()
  }
}

/** SQL 查数：/agent/sql/ask → 答案 + 结果表卡 */
async function runSql(text: string) {
  sending.value = true
  const msg = pushMsg(makeTextMsg('查数据', '', '正在查询数据…'))
  msg.reqCap = 'sql'; msg.reqQuestion = text
  scrollToBottom()
  try {
    const res = await sqlAskApi(text)
    msg.kind = 'sql'
    msg.sql = { answer: res.answer, sql: res.sql, rows: res.rows, rowCount: res.rowCount, error: res.error }
    msg.text = undefined
  } catch (e: any) {
    msg.text = '查询失败：' + ((e && (e.msg || e.message)) || '服务暂不可用')
  } finally {
    sending.value = false
    scrollToBottom()
  }
}

/** 后端 act 详情 → 结果卡负载 */
function toActView(d: AgentActDetail, taskId: number): Partial<AgentActPayload> {
  const status = (d.task && d.task.status) || 'RUNNING'
  return {
    taskId,
    status,
    currentStep: d.currentStep || '',
    progress: d.progress || 0,
    running: status === 'PENDING' || status === 'RUNNING',
    steps: actStepsFromRaw((d.steps || []) as any),
    answer: d.answer,
    refs: d.refs || [],
    truncated: !!d.truncated,
    degradeReason: d.degradeReason,
    errorMsg: (d.task && (d.task as any).errorMsg) || undefined
  }
}

/** 执行型智能体：提交目标 → 轮询步骤（RUNNING 期间即可见过程）→ 收尾展示答案/来源 */
async function runAct(text: string) {
  sending.value = true
  const cs = selectedCourse.value?.title
  const goal = cs && text.indexOf(cs) < 0 ? `${text}（课程：${cs}）` : text
  const msg = pushMsg(makeActMsg())
  scrollToBottom()
  const apply = (d: AgentActDetail, tid: number) => {
    if (!msg.act) return
    const v = toActView(d, tid)
    if (msg.act.cancelRequested) {
      v.running = false
      if (v.status === 'PENDING' || v.status === 'RUNNING') { v.status = 'CANCELED'; v.currentStep = '已取消' }
    }
    Object.assign(msg.act, v)
    if (d.intent) msg.intent = d.intent
    if (d.memoryCandidates && d.memoryCandidates.length) msg.memoryCandidates = d.memoryCandidates
    scrollToBottom()
  }
  try {
    const submit = await submitActApi({ goal, sessionId: currentSessionId.value || undefined })
    currentSessionId.value = submit.sessionId
    currentId.value = submit.sessionId
    if (msg.act) { msg.act.taskId = submit.taskId; msg.act.status = submit.status }
    const detail = await pollAct(submit.taskId, { onStep: (d) => apply(d, submit.taskId) })
    apply(detail, submit.taskId)
    refreshSessions()
  } catch (e: any) {
    if (msg.act && !msg.act.cancelRequested) {
      msg.act.running = false
      msg.act.status = 'FAILED'
      msg.act.currentStep = '执行失败'
      msg.act.errorMsg = (e && (e.msg || e.message)) || '服务暂不可用'
    }
  } finally {
    sending.value = false
    scrollToBottom()
  }
}

/** 停止：后端同步落 CANCELED，pollAct 会在下一轮自然结束 */
async function onCancelAct(m: AgentMessage) {
  const act = m.act
  if (!act || !act.taskId) return
  act.cancelRequested = true
  act.running = false
  act.status = 'CANCELED'
  act.currentStep = '已取消'
  try { await cancelTaskApi(act.taskId) }
  catch (e: any) { uni.showToast({ title: (e && (e.msg || e.message)) || '取消失败', icon: 'none' }) }
}

async function onRegenerate(m: AgentMessage) {
  if (sending.value) return
  const course = m.reqCourseTitle || m.courseTitle || replyCourse()
  // 后端未就绪：本地 mock 重生成
  if (!API_READY.agent) {
    if (m.kind === 'summary') messages.value.push(makeSummaryMsg(course))
    else if (m.kind === 'ppt') messages.value.push(makePptMsg(course))
    else if (m.kind === 'answer') messages.value.push(makeAnswerMsg(course))
    else messages.value.push(makeTextMsg(m.capabilityLabel || '课程问答', course, '已重新生成回答（本地占位）。'))
    scrollToBottom()
    return
  }
  // 真实模式：按原始问题重新调用对应能力
  const q = m.reqQuestion || ''
  const cap = m.reqCap || 'qa'
  if (!q) { uni.showToast({ title: '无法重新生成：缺少原始问题', icon: 'none' }); return }
  if (cap === 'ppt') { await runPpt(q, course); return }
  if (cap === 'sql') { await runSql(q); return }
  if (cap === 'act') { await runAct(q); return }
  if (cap === 'video') { uni.showToast({ title: '请在视频播放页点「阿星总结」', icon: 'none' }); return }
  if (isAgentSocketOpen()) await sendStream(q, cap, m.reqCourseId)
  else await sendSync(q, cap, m.reqCourseId)
}

function onMakePpt(m: AgentMessage) {
  if (sending.value) return
  const course = m.courseTitle || replyCourse()
  const goal = `把《${course}》做成一份 PPT`
  messages.value.push(makeUserMsg(goal))
  if (!API_READY.agent) { messages.value.push(makePptMsg(course)); scrollToBottom(); return }
  runPpt(goal, course)
}

/** 发到论坛：把回答内容带到发帖页预填 */
function onSendToForum(m: AgentMessage) {
  const content = (m.answer && m.answer.answer) || m.text || ''
  if (!content) { uni.showToast({ title: '暂无可发布内容', icon: 'none' }); return }
  const title = m.courseTitle ? `《${m.courseTitle}》学习问答` : '阿星学习问答'
  uni.navigateTo({
    url: `/pages-sub/article/publish?title=${encodeURIComponent(title)}&content=${encodeURIComponent(content)}`
  })
}

function onPresent(p: AgentPptPayload) { setDeck(p); uni.navigateTo({ url: '/pages-sub/agent/present' }) }
function onExportPpt(p: AgentPptPayload) {
  if (!p || !p.fileUrl) { uni.showToast({ title: '暂无可下载文件', icon: 'none' }); return }
  uni.showLoading({ title: '下载中…' })
  uni.downloadFile({
    url: p.fileUrl,
    success: (res: any) => {
      uni.hideLoading()
      if (res.statusCode !== 200) { uni.showToast({ title: '下载失败', icon: 'none' }); return }
      uni.openDocument({ filePath: res.tempFilePath, fileType: 'pptx', showMenu: true, fail: () => uni.showToast({ title: '该文件无法直接打开', icon: 'none' }) })
    },
    fail: () => { uni.hideLoading(); uni.showToast({ title: '下载失败', icon: 'none' }) }
  })
}

/* ===== 抽屉事件 ===== */
function onNewChat() {
  drawerVisible.value = false
  inputText.value = ''
  selectedCapability.value = ''
  selectedCourse.value = null
  attachments.value = []
  messages.value = []
  currentSessionId.value = 0
  uni.showToast({ title: '已开启新对话', icon: 'none' })
}
async function onSelect(id: number) {
  currentId.value = id
  currentSessionId.value = id
  drawerVisible.value = false
  if (!API_READY.agent) return
  try {
    const rows = await listMessagesApi(id)
    messages.value = (rows || []).map(mapHistoryMessage).filter((x): x is AgentMessage => !!x)
    scrollToBottom()
  } catch (e) { /* 保持当前 */ }
}

/** 从 refsJson 取图片地址（image_text 存 {images:[{url}]}） */
function parseImages(refsJson?: string): string[] {
  const o = safeParseJson(refsJson)
  if (o && Array.isArray(o.images)) return o.images.map((x: any) => x && x.url).filter(Boolean)
  return []
}
function taskLabel(t?: string): string {
  return t === 'ppt' ? '生成PPT' : t === 'video_summary' ? '视频总结' : t === 'video_subtitle' ? '视频字幕' : t === 'act' ? '执行任务' : '任务'
}

/** 后端历史消息 → 前端消息：按 contentType 还原表格/结果卡/图片，老消息无 task 时降级纯文本 */
function mapHistoryMessage(r: any): AgentMessage | null {
  const role: 'user' | 'agent' = r.role === 'assistant' ? 'agent' : 'user'
  const id = r.messageId || Math.floor(Math.random() * 1e9)
  const contentType = r.contentType || 'text'

  if (contentType === 'table') {
    const snap = safeParseJson(r.resultJson) || {}
    return { id, role: 'agent', kind: 'sql', capabilityLabel: '查数据', text: '',
      sql: { answer: r.content || '', sql: snap.sql, rows: Array.isArray(snap.rows) ? snap.rows : [], rowCount: snap.rowCount, error: snap.error } }
  }

  if (contentType === 'task') {
    const t = r.task || {}
    const st = t.status
    if (st === 'PENDING' || st === 'RUNNING') return { id, role: 'agent', kind: 'text', capabilityLabel: taskLabel(t.taskType), text: '任务进行中，稍后可回到本会话查看结果…' }
    if (st === 'FAILED') return { id, role: 'agent', kind: 'text', capabilityLabel: taskLabel(t.taskType), text: '任务失败：' + (t.errorMsg || '未知错误') }
    if (st === 'CANCELED') return { id, role: 'agent', kind: 'text', capabilityLabel: taskLabel(t.taskType), text: '任务已取消' }
    const out = safeParseJson(t.outputJson) || {}
    if (t.taskType === 'ppt') return { id, role: 'agent', kind: 'ppt', capabilityLabel: '生成PPT', ppt: pptFromOutput(out) }
    if (t.taskType === 'video_summary') {
      const meta = [out.videoTitle, out.durationMinutes ? out.durationMinutes + ' 分钟' : '', out.fallback ? '（基于元数据）' : ''].filter(Boolean).join(' · ')
      return { id, role: 'agent', kind: 'text', capabilityLabel: '视频总结', text: (out.summary || '（无总结内容）') + (meta ? '\n\n' + meta : '') }
    }
    if (t.taskType === 'video_subtitle') {
      return { id, role: 'agent', kind: 'text', capabilityLabel: '视频字幕', text: '字幕已生成' + ((out.subtitleVttUrl || out.subtitleUrl) ? '，可在视频播放页查看' : '') }
    }
    if (t.taskType === 'act') {
      const m: AgentMessage = { id, role: 'agent', kind: 'text', capabilityLabel: '执行任务', text: out.answer || r.content || '任务已完成' }
      if (Array.isArray(out.refs) && out.refs.length) m.refs = out.refs
      return m
    }
    return { id, role: 'agent', kind: 'text', capabilityLabel: taskLabel(t.taskType), text: r.content || '任务已完成' }
  }

  if (contentType === 'image_text') {
    return { id, role, kind: 'text', text: r.content || '', images: parseImages(r.refsJson) }
  }

  const m: AgentMessage = { id, role, kind: 'text', text: r.content || '' }
  if (role === 'agent') {
    m.capabilityLabel = '课程问答'
    const refs = parseRefs(r.refsJson)
    if (refs.length) m.refs = refs
  }
  return m
}

function onOpenMemory() {
  drawerVisible.value = false
  memoryVisible.value = true
}

function goBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/index/index' })
}

/* 从课程详情「问这门课程」进入：预选课程 + 占位符课程化 */
onLoad((query) => {
  const cid = Number((query && query.courseId) || 0)
  const ct = query && query.courseTitle ? decodeURIComponent(String(query.courseTitle)) : ''
  if (ct) selectedCourse.value = { courseId: cid, title: ct, desc: '' }
})

/* ===== 会话管理：重命名 / 删除（⋯ 或长按触发）===== */
function onSessionAction(s: AgentSession) {
  uni.showActionSheet({
    itemList: ['重命名', '删除该会话'],
    success: (res: any) => {
      if (res.tapIndex === 0) renameSession(s)
      else if (res.tapIndex === 1) removeSession(s)
    }
  })
}
function renameSession(s: AgentSession) {
  uni.showModal({
    title: '重命名会话',
    editable: true,
    placeholderText: '输入新标题（30 字以内）',
    content: s.title,
    success: async (r: any) => {
      if (!r.confirm) return
      const title = String(r.content || '').trim().slice(0, 30)
      if (!title) { uni.showToast({ title: '标题不能为空', icon: 'none' }); return }
      if (!API_READY.agent) { s.title = title; return }
      try {
        await renameSessionApi(s.sessionId, title)
        s.title = title
        uni.showToast({ title: '已重命名', icon: 'none' })
      } catch (e: any) { uni.showToast({ title: (e && (e.msg || e.message)) || '重命名失败', icon: 'none' }) }
    }
  })
}
async function removeSession(s: AgentSession) {
  uni.showModal({
    title: '删除会话',
    content: '删除后该会话的全部消息将不可恢复，确定删除？',
    confirmColor: '#D04030',
    success: async (r: any) => {
      if (!r.confirm) return
      if (!API_READY.agent) {
        sessions.value = sessions.value.filter((x) => x.sessionId !== s.sessionId)
        if (currentId.value === s.sessionId) { messages.value = []; currentId.value = 0; currentSessionId.value = 0 }
        return
      }
      try {
        await deleteSessionApi(s.sessionId)
        sessions.value = sessions.value.filter((x) => x.sessionId !== s.sessionId)
        if (currentId.value === s.sessionId || currentSessionId.value === s.sessionId) {
          currentId.value = 0
          currentSessionId.value = 0
          messages.value = []
        }
        uni.showToast({ title: '已删除', icon: 'none' })
      } catch (e: any) { uni.showToast({ title: (e && (e.msg || e.message)) || '删除失败', icon: 'none' }) }
    }
  })
}

</script>

<style lang="scss" scoped>
.assistant-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
  box-sizing: border-box;
  @include eduPageGradientStrong;
}

/* 顶部栏 */
.nav-bar { padding-left: 16rpx; padding-right: 16rpx; }
.nav-inner { display: flex; align-items: center; padding: 8rpx 0; }
.nav-back { width: 64rpx; height: 64rpx; border-radius: 50%; background-color: $edu-surface; display: flex; align-items: center; justify-content: center; box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.05); flex-shrink: 0; margin-right: 12rpx; }
.back-icon { font-size: 36rpx; color: $edu-text-primary; }
.nav-menu { width: 64rpx; height: 64rpx; border-radius: 50%; background-color: $edu-surface; display: flex; align-items: center; justify-content: center; box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.05); flex-shrink: 0; }
.menu-icon { font-size: 32rpx; color: $edu-text-primary; }
.nav-brand { display: flex; align-items: center; margin-left: 16rpx; flex: 1; min-width: 0; }
.nav-avatar { width: 64rpx; height: 64rpx; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; margin-right: 16rpx; flex-shrink: 0; }
.nav-avatar-img { width: 100%; height: 100%; display: block; }
.nav-brand-text { display: flex; flex-direction: column; min-width: 0; }
.nav-name { font-size: 32rpx; font-weight: 700; color: $edu-text-primary; line-height: 1.2; }
.nav-sub { font-size: 22rpx; color: $edu-text-hint; margin-top: 2rpx; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nav-close { width: 64rpx; height: 64rpx; border-radius: 50%; background-color: $edu-surface; display: flex; align-items: center; justify-content: center; box-shadow: 0 4rpx 12rpx rgba(0, 0, 0, 0.05); flex-shrink: 0; }
.nav-close-icon { font-size: 32rpx; color: $edu-text-primary; }

/* 主体 */
.agent-body { flex: 1; min-height: 0; padding: 8rpx 32rpx 24rpx; box-sizing: border-box; }
.empty-title { display: block; font-size: 36rpx; font-weight: 700; color: $edu-text-primary; margin: 16rpx 0 24rpx; }
.sug-card {
  display: flex; align-items: center; padding: 28rpx; margin-bottom: 24rpx;
  border-radius: 28rpx; background-color: $edu-surface;
  box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.04);
}
.sug-icon { width: 72rpx; height: 72rpx; border-radius: 20rpx; display: flex; align-items: center; justify-content: center; margin-right: 24rpx; flex-shrink: 0; }
.sug-icon-blue { background-color: rgba(54, 119, 239, 0.12); }
.sug-icon-teal { background-color: rgba(0, 176, 192, 0.12); }
.sug-icon-emoji { font-size: 40rpx; }
.sug-icon-blue .sug-icon-emoji { color: $edu-primary; }
.sug-icon-teal .sug-icon-emoji { color: $edu-accent-teal; }
.sug-text { flex: 1; font-size: 32rpx; color: $edu-text-primary; }
.sug-add { font-size: 40rpx; color: $edu-text-hint; margin-left: 12rpx; }
.empty-hint { display: block; font-size: 26rpx; color: $edu-text-hint; margin-top: 8rpx; }

/* 对话流 */
.msg-list { padding-top: 8rpx; }
.msg { margin-bottom: 32rpx; }
.msg-user { display: flex; justify-content: flex-end; }
.msg-agent { display: block; }
.bubble-user { max-width: 78%; padding: 22rpx 30rpx; border-radius: 28rpx 28rpx 8rpx 28rpx; @include eduBrandGradient; }
.bubble-user-text { font-size: 30rpx; color: #FFFFFF; line-height: 1.5; }
.bubble-imgs { display: flex; flex-wrap: wrap; margin-top: 12rpx; }
.bubble-img { width: 160rpx; height: 160rpx; border-radius: 16rpx; margin: 8rpx 8rpx 0 0; background-color: rgba(255, 255, 255, 0.2); }
.answer-head { display: flex; align-items: center; margin-bottom: 16rpx; }
.answer-by { font-size: 26rpx; color: $edu-text-hint; margin-right: 16rpx; }
.intent-tag { font-size: 22rpx; padding: 4rpx 14rpx; border-radius: 14rpx; margin-right: 16rpx; }
.intent-normal { color: $edu-primary; background-color: rgba(54, 119, 239, 0.10); }
.intent-info { color: #0A8A8F; background-color: rgba(0, 176, 192, 0.12); }
.intent-chat { color: $edu-text-hint; background-color: $edu-surface-variant; }
.intent-warn { color: #C77700; background-color: rgba(199, 119, 0, 0.12); }
.intent-safety { color: #D04030; background-color: rgba(208, 64, 48, 0.12); }
.answer-course { display: inline-flex; align-items: center; padding: 8rpx 20rpx; border-radius: 24rpx; background-color: rgba(54, 119, 239, 0.12); }
.answer-course-text { font-size: 26rpx; color: $edu-primary; }
.answer-course-caret { font-size: 24rpx; color: $edu-primary; margin-left: 8rpx; }
.bubble-agent { max-width: 88%; padding: 24rpx 28rpx; border-radius: 8rpx 28rpx 28rpx 28rpx; background-color: $edu-surface; box-shadow: 0 6rpx 18rpx rgba(0, 0, 0, 0.04); }
.bubble-agent-text { font-size: 30rpx; color: $edu-text-primary; line-height: 1.6; }
.bubble-caret { font-size: 30rpx; color: $edu-primary; margin-left: 4rpx; animation: caret-blink 1s steps(2, start) infinite; }
@keyframes caret-blink { to { visibility: hidden; } }
.ref-row { display: flex; flex-wrap: wrap; margin-top: 16rpx; }
.ref-chip { font-size: 22rpx; color: $edu-primary; background-color: rgba(54, 119, 239, 0.10); padding: 6rpx 16rpx; border-radius: 16rpx; margin-right: 12rpx; margin-bottom: 8rpx; }
.action-row { display: flex; margin-top: 20rpx; }
.action-chip { display: inline-flex; align-items: center; height: 68rpx; padding: 0 28rpx; border-radius: 34rpx; background-color: $edu-surface; box-shadow: 0 6rpx 16rpx rgba(0, 0, 0, 0.05); margin-right: 20rpx; }
.action-chip-icon { font-size: 28rpx; color: $edu-text-secondary; margin-right: 10rpx; }
.action-chip-text { font-size: 28rpx; color: $edu-text-secondary; }
.bottom-anchor { height: 1rpx; }

/* 输入栏 */
.input-bar { padding: 16rpx 24rpx calc(16rpx + env(safe-area-inset-bottom)); }
.input-card {
  border-radius: 32rpx; background-color: $edu-surface;
  border: 2rpx solid rgba(54, 119, 239, 0.22);
  padding: 20rpx 20rpx 16rpx;
}
/* 已选课程标签行 */
.ctx-row { display: flex; align-items: center; margin-bottom: 12rpx; padding: 10rpx 20rpx; border-radius: 16rpx; background-color: rgba(54, 119, 239, 0.10); }
.ctx-icon { font-size: 26rpx; margin-right: 10rpx; }
.ctx-text { flex: 1; font-size: 26rpx; color: $edu-primary; }
.ctx-remove { font-size: 26rpx; color: $edu-text-hint; padding: 0 8rpx; }
/* 已上传图片缩略图行 */
.attach-row { display: flex; flex-wrap: wrap; margin-bottom: 12rpx; }
.attach-item { position: relative; width: 140rpx; height: 140rpx; margin-right: 16rpx; margin-bottom: 8rpx; }
.attach-img { width: 140rpx; height: 140rpx; border-radius: 20rpx; }
.attach-remove { position: absolute; top: -10rpx; right: -10rpx; width: 40rpx; height: 40rpx; border-radius: 50%; background-color: rgba(0, 0, 0, 0.55); display: flex; align-items: center; justify-content: center; }
.attach-remove-icon { font-size: 24rpx; color: #FFFFFF; }
.agent-input { height: 64rpx; font-size: 30rpx; color: $edu-text-primary; padding: 0 8rpx; }
.agent-ph { color: $edu-text-hint; font-size: 30rpx; }
.tool-row { display: flex; align-items: center; margin-top: 12rpx; }
.cap-plus { width: 64rpx; height: 64rpx; border-radius: 50%; background-color: $edu-surface-variant; display: flex; align-items: center; justify-content: center; flex-shrink: 0; margin-right: 16rpx; }
.cap-plus-icon { font-size: 40rpx; color: $edu-primary; }
.cap-scroll { flex: 1; min-width: 0; white-space: nowrap; }
.cap-track { display: inline-flex; align-items: center; }
.cap-chip {
  display: inline-flex; align-items: center; height: 64rpx; padding: 0 24rpx;
  border-radius: 32rpx; background-color: $edu-surface-variant; margin-right: 16rpx; flex-shrink: 0;
}
.cap-chip-icon { font-size: 26rpx; margin-right: 8rpx; }
.cap-chip-label { font-size: 28rpx; color: $edu-text-secondary; }
.cap-chip-active { background-color: $edu-primary; .cap-chip-label { color: #FFFFFF; } .cap-chip-icon, .cap-chip-caret, .cap-chip-remove { color: #FFFFFF; } }
.cap-chip-caret { font-size: 30rpx; line-height: 1; margin-left: 10rpx; }
.cap-chip-remove { font-size: 28rpx; line-height: 1; margin-left: 14rpx; padding: 0 4rpx; }

.send-btn { width: 72rpx; height: 72rpx; border-radius: 50%; background-color: $edu-surface-variant; display: flex; align-items: center; justify-content: center; flex-shrink: 0; margin-left: 12rpx; }
.send-icon { font-size: 36rpx; color: $edu-text-hint; }
.send-btn-active { @include eduBrandGradient; .send-icon { color: #FFFFFF; } }
</style>