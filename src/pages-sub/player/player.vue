<template>
  <view class="player-page">
    <video
        v-if="playUrl"
        id="course-video"
        :key="currentLessonId"
        class="player-video"
        :src="playUrl"
        :autoplay="true"
        :show-fullscreen-btn="true"
        :enable-play-gesture="true"
        :initial-time="initialTime"
        @timeupdate="onTimeUpdate"
        @ended="onEnded"
        @play="applyRate"
    />
    <view v-else class="player-video player-video-ph">
      <LoadingState v-if="state === 'loading'" text="正在加载课程…" />
      <ErrorState v-else-if="state === 'error'" text="加载失败" @retry="loadCourse" />
      <view v-else class="player-empty"><text class="player-empty-text">该课程暂无可播放视频</text></view>
    </view>

    <!-- 付费未购买：覆盖播放区，引导购买（首节仍可试看） -->
    <view class="lock-wrap" v-if="currentLocked">
      <view class="lock-card">
        <text class="lock-icon">🔒</text>
        <text class="lock-title">试看结束，购买后可观看完整课程</text>
        <text class="lock-sub">共 {{ allLessons.length }} 节视频，购买即可全部观看</text>
        <view class="lock-buy" @tap="handleBuy"><text class="lock-buy-text">¥{{ priceText }} 立即购买</text></view>
      </view>
    </view>

    <!-- 顶部栏 -->
    <view class="player-top" :style="{ paddingTop: statusBarHeight + 'px' }">
      <view class="player-top-inner" :style="{ height: navContentHeight + 'px' }">
        <view class="pt-back" @tap="goBack"><text class="pt-back-icon">←</text></view>
        <view class="pt-info">
          <text class="pt-title">{{ course ? course.title : '' }}</text>
          <text class="pt-lesson" v-if="currentLesson">{{ currentLesson.title }}</text>
        </view>
      </view>
    </view>

    <!-- 右侧：倍速（避开胶囊区，放在目录下方） -->
    <view class="speed-btn" @tap="openSpeed"><text class="speed-btn-text">{{ speedLabel }}</text></view>
    <!-- 右侧：目录开关 -->
    <view class="catalog-btn" @tap="toggleCatalog"><text class="catalog-btn-text">目录</text></view>
    <!-- 右侧：阿星总结（视频总结，video_id = 当前小节） -->
    <view class="ai-summary-btn" @tap="askSummary"><text class="ai-summary-btn-text">✦ 总结</text></view>
    <!-- 右侧：阿星字幕（ASR 语音转写，异步任务） -->
    <view class="ai-subtitle-btn" @tap="askSubtitle()"><text class="ai-subtitle-btn-text">✦ 字幕</text></view>

    <!-- 小节目录抽屉 -->
    <view class="catalog-mask" v-if="showCatalog" @tap="showCatalog = false"></view>
    <scroll-view class="catalog-drawer" scroll-y v-if="showCatalog && course">
      <text class="drawer-title">课程目录</text>
      <view class="drawer-chapter" v-for="ch in course.chapters" :key="ch.chapterId">
        <text class="drawer-chapter-title">{{ ch.title }}</text>
        <view
            class="drawer-lesson"
            :class="{ 'drawer-lesson-active': currentLessonId === ls.lessonId }"
            v-for="ls in ch.lessons"
            :key="ls.lessonId"
            @tap="switchLesson(ls)"
        >
          <text class="drawer-lesson-title">{{ ls.title }}</text>
          <text class="drawer-lesson-lock" v-if="isLessonLocked(ls.lessonId)">🔒</text>
          <text class="drawer-lesson-duration">{{ formatDuration(ls.duration) }}</text>
        </view>
      </view>
    </scroll-view>

    <!-- 视频总结弹层 -->
    <view class="sum-mask" v-if="summaryVisible" @tap="summaryVisible = false"></view>
    <scroll-view class="sum-sheet" scroll-y v-if="summaryVisible">
      <view class="sum-head">
        <text class="sum-title">阿星 · 视频总结</text>
        <text class="sum-close" @tap="summaryVisible = false">✕</text>
      </view>
      <text class="sum-meta" v-if="summaryMeta">{{ summaryMeta }}</text>
      <LoadingState v-if="summaryLoading" text="阿星正在总结这条视频…" />
      <text v-else class="sum-text">{{ summaryText }}</text>
    </scroll-view>

    <!-- 视频字幕弹层 -->
    <view class="sum-mask" v-if="subtitleVisible" @tap="subtitleVisible = false"></view>
    <scroll-view class="sum-sheet" scroll-y v-if="subtitleVisible">
      <view class="sum-head">
        <text class="sum-title">阿星 · 视频字幕</text>
        <text class="sum-close" @tap="subtitleVisible = false">✕</text>
      </view>
      <text class="sum-meta" v-if="subtitleMeta">{{ subtitleMeta }}</text>
      <LoadingState v-if="subtitleLoading" text="阿星正在转写语音，长视频可能需要几分钟…" />
      <block v-else>
        <text class="sum-text">{{ subtitleText }}</text>
        <view class="sub-actions" v-if="subtitleUrl">
          <view class="sub-btn sub-btn-primary" @tap="downloadSubtitle"><text class="sub-btn-primary-text">下载 .vtt 字幕</text></view>
          <view class="sub-btn" @tap="copySubtitleUrl"><text class="sub-btn-text">复制链接</text></view>
          <view class="sub-btn" @tap="regenerateSubtitle"><text class="sub-btn-text">重新转写</text></view>
        </view>
      </block>
    </scroll-view>

    <!-- 倍速选择面板 -->
    <view class="speed-mask" v-if="showSpeedSheet" @tap="showSpeedSheet = false"></view>
    <view class="speed-sheet" v-if="showSpeedSheet">
      <text class="speed-sheet-title">播放速度</text>
      <view class="speed-options">
        <view
            v-for="r in rates"
            :key="r"
            class="speed-opt"
            :class="{ 'speed-opt-active': playbackRate === r }"
            @tap="setRate(r)"
        >
          <text class="speed-opt-text">{{ r.toFixed(2) }}x</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import LoadingState from '@/components/LoadingState.vue'
import ErrorState from '@/components/ErrorState.vue'
import { getCourseDetailApi, formatDuration, purchaseCourseApi } from '@/api/course'
import { reportStudyApi } from '@/api/study'
import { reportHistoryApi, getHistoryProgressApi } from '@/api/interaction'
import { videoSummaryApi, videoSubtitleApi, pollTask } from '@/api/agent'
import { safeParseJson } from '@/types/agent'
import { API_READY } from '@/config/apiStatus'
import type { CourseDetailDto, LessonDto } from '@/types/course'

const statusBarHeight = ref<number>(0)
const navContentHeight = ref<number>(44)
const sysInfo = uni.getSystemInfoSync()
statusBarHeight.value = sysInfo.statusBarHeight || 0
// #ifdef MP-WEIXIN
const menuButton = uni.getMenuButtonBoundingClientRect()
if (menuButton) navContentHeight.value = (menuButton.top - statusBarHeight.value) * 2 + menuButton.height
// #endif

const courseId = ref<number>(0)
const currentLessonId = ref<number>(0)
const course = ref<CourseDetailDto | null>(null)
const playUrl = ref<string>('')
const state = ref<'loading' | 'error' | 'ready'>('loading')
const showCatalog = ref<boolean>(false)
const initialTime = ref<number>(0)
let explicitLesson = false

/* ===== 阿星视频总结 ===== */
const summaryVisible = ref<boolean>(false)
const summaryLoading = ref<boolean>(false)
const summaryText = ref<string>('')
const summaryMeta = ref<string>('')

/* ===== 阿星视频字幕（/agent/video/subtitle 异步任务）===== */
const subtitleVisible = ref<boolean>(false)
const subtitleLoading = ref<boolean>(false)
const subtitleText = ref<string>('')
const subtitleMeta = ref<string>('')
const subtitleUrl = ref<string>('')

const rates = [0.75, 1.0, 1.25, 1.5, 2.0]
const playbackRate = ref<number>(1.0)
const speedLabel = computed<string>(() => playbackRate.value.toFixed(2) + 'x')
const showSpeedSheet = ref<boolean>(false)

const allLessons = computed<LessonDto[]>(() => {
  if (!course.value) return []
  return course.value.chapters.reduce<LessonDto[]>((acc, ch) => acc.concat(ch.lessons || []), [])
})
const currentLesson = computed<LessonDto | null>(() => allLessons.value.find((l) => l.lessonId === currentLessonId.value) || null)

/* ===== 付费锁定：仅首节可试看，其余覆盖购买引导 ===== */
const isLocked = computed<boolean>(() => !!course.value?.videoLocked)
function lessonIndexOf(lessonId: number): number {
  return allLessons.value.findIndex((l) => l.lessonId === lessonId)
}
function isLessonLocked(lessonId: number): boolean {
  if (!isLocked.value) return false
  const idx = lessonIndexOf(lessonId)
  return idx > 0
}
const currentLocked = computed<boolean>(() => isLessonLocked(currentLessonId.value))
const priceText = computed<string>(() => Number(course.value?.price || 0).toFixed(2))

async function loadCourse() {
  state.value = 'loading'
  try {
    course.value = await getCourseDetailApi(courseId.value)
    if (!currentLessonId.value && allLessons.value.length) currentLessonId.value = allLessons.value[0].lessonId
    await applyResume()
    applyPlayUrl()
  } catch (e) {
    state.value = 'error'
  }
}

/** 断点续播：查 /history/progress；外部进入（未指定小节）回到上次小节，位置匹配则从断点起播 */
async function applyResume() {
  if (!courseId.value) return
  try {
    const p = await getHistoryProgressApi('course', courseId.value)
    if (!p.found) return
    if (!explicitLesson && p.videoId && allLessons.value.some((l) => l.lessonId === p.videoId)) {
      currentLessonId.value = p.videoId
    }
    const sameLesson = !p.videoId || p.videoId === currentLessonId.value
    const dur = currentLesson.value?.duration || p.duration || 0
    if (sameLesson && p.position && p.position > 2 && (!dur || p.position < dur - 5)) {
      initialTime.value = Math.floor(p.position)
    }
  } catch (e) { /* 查断点失败不影响正常播放 */ }
}

/** 播放地址来自详情返回的视频直链（后端无独立播放凭证接口）；锁定的小节不给地址 */
function applyPlayUrl() {
  if (currentLocked.value) {
    playUrl.value = ''
    state.value = 'ready'
    return
  }
  const ls = currentLesson.value
  playUrl.value = (ls && ls.playUrl) || ''
  state.value = 'ready'
}

function switchLesson(ls: LessonDto) {
  currentLessonId.value = ls.lessonId
  showCatalog.value = false
  initialTime.value = 0
  lastCurrentTime = 0
  lastReportTs = 0
  applyPlayUrl()
}

function onEnded() {
  const vid = currentLessonId.value
  if (vid) {
    reportStudyApi({ targetType: 'courseVideo', videoId: vid, seconds: 5, finished: 1 }).catch(() => {})
    reportHistoryApi({ targetType: 'course', targetId: courseId.value, videoId: vid, position: currentLesson.value?.duration || 0, duration: currentLesson.value?.duration }).catch(() => {})
  }
  const idx = allLessons.value.findIndex((l) => l.lessonId === currentLessonId.value)
  if (idx >= 0 && idx < allLessons.value.length - 1) {
    uni.showToast({ title: '即将播放下一节', icon: 'none' })
    switchLesson(allLessons.value[idx + 1])
  }
}

let lastReportTs = 0
let lastCurrentTime = 0

function onTimeUpdate(e: any) {
  const now = Date.now()
  if (now - lastReportTs < 15000) return   // 心跳：约 15s 上报一次
  lastReportTs = now
  const cur = Math.floor((e && e.detail && e.detail.currentTime) || 0)
  let delta = cur - lastCurrentTime
  lastCurrentTime = cur
  if (delta <= 0) delta = 1     // seek / 倍速抖动兜底，至少计 1 秒
  if (delta > 30) delta = 30    // 单次最多 30 秒，防拖动跳秒刷分
  const vid = currentLessonId.value
  if (!vid) return
  reportStudyApi({ targetType: 'courseVideo', videoId: vid, seconds: delta }).catch(() => {})
  reportHistoryApi({ targetType: 'course', targetId: courseId.value, videoId: vid, position: cur, duration: currentLesson.value?.duration }).catch(() => {})
}

function openSpeed() {
  showSpeedSheet.value = true
}

/** 应用当前倍速到播放器；video 重建（切小节）后由 @play 再次调用 */
function applyRate() {
  const ctx = uni.createVideoContext('course-video')
  if (ctx) ctx.playbackRate(playbackRate.value)
}

function setRate(r: number) {
  playbackRate.value = r
  showSpeedSheet.value = false
  applyRate()
  uni.showToast({ title: '倍速 ' + speedLabel.value, icon: 'none' })
}

function toggleCatalog() { showCatalog.value = !showCatalog.value }

/** 播放器内直接购买：mock 支付，成功后解锁当前课程并续播 */
function handleBuy() {
  if (!course.value) return
  uni.showModal({
    title: '购买课程',
    content: `确认以 ¥${priceText.value} 购买《${course.value.title}》？`,
    success: async (res) => {
      if (!res.confirm) return
      uni.showLoading({ title: '支付中…' })
      try {
        await purchaseCourseApi(course.value!.courseId)
        course.value = { ...course.value!, videoLocked: false, isJoined: true }
        applyPlayUrl()
        uni.showToast({ title: '购买成功', icon: 'success' })
      } catch (e) {
        uni.showToast({ title: '购买失败', icon: 'none' })
      } finally {
        uni.hideLoading()
      }
    }
  })
}

/** 总结当前小节视频：POST /agent/video/summary → 轮询任务 → 展示 summary */
async function askSummary() {
  const vid = currentLessonId.value
  if (!vid) { uni.showToast({ title: '当前无可总结视频', icon: 'none' }); return }
  summaryVisible.value = true
  summaryMeta.value = currentLesson.value ? currentLesson.value.title : ''
  if (!API_READY.agent) { summaryLoading.value = false; summaryText.value = '（后端智能体未接入）'; return }
  summaryLoading.value = true
  summaryText.value = ''
  try {
    const taskId = await videoSummaryApi(vid)
    const task = await pollTask(taskId, { interval: 2000, timeout: 180000 })
    if (task.status === 'SUCCESS') {
      const out = safeParseJson(task.outputJson) || {}
      summaryText.value = out.summary || '（无总结内容）'
      summaryMeta.value = [out.videoTitle, out.durationMinutes ? out.durationMinutes + ' 分钟' : '', out.fallback ? '（基于元数据）' : ''].filter(Boolean).join(' · ')
    } else {
      summaryText.value = '总结失败：' + (task.errorMsg || '未知错误')
    }
  } catch (e: any) {
    summaryText.value = '总结失败：' + ((e && (e.msg || e.message)) || '服务暂不可用')
  } finally {
    summaryLoading.value = false
  }
}

/** 生成当前小节字幕：POST /agent/video/subtitle → 轮询 → vtt 链接；force=true 强制重转 */
async function askSubtitle(force = false) {
  const vid = currentLessonId.value
  if (!vid) { uni.showToast({ title: '当前无可转写视频', icon: 'none' }); return }
  if (subtitleLoading.value) return
  subtitleVisible.value = true
  if (!API_READY.agent) { subtitleText.value = '（后端智能体未接入）'; subtitleUrl.value = ''; return }
  subtitleLoading.value = true
  subtitleText.value = ''
  subtitleMeta.value = currentLesson.value ? currentLesson.value.title : ''
  subtitleUrl.value = ''
  try {
    const taskId = await videoSubtitleApi(vid, force)
    const task = await pollTask(taskId, { interval: 2500, timeout: 300000 })
    if (task.status === 'SUCCESS') {
      const out = safeParseJson(task.outputJson) || {}
      subtitleUrl.value = out.subtitleVttUrl || out.subtitleUrl || ''
      subtitleText.value = subtitleUrl.value ? '字幕已生成，可下载 .vtt 字幕文件或复制链接查看。' : '转写完成，但未返回字幕文件。'
      subtitleMeta.value = [currentLesson.value?.title, out.segments ? out.segments + ' 段' : '', out.language || ''].filter(Boolean).join(' · ')
    } else {
      subtitleText.value = '字幕生成失败：' + (task.errorMsg || '未知错误')
    }
  } catch (e: any) {
    subtitleText.value = '字幕生成失败：' + ((e && (e.msg || e.message)) || '服务暂不可用')
  } finally {
    subtitleLoading.value = false
  }
}
function regenerateSubtitle() { askSubtitle(true) }
function copySubtitleUrl() {
  if (!subtitleUrl.value) return
  uni.setClipboardData({ data: subtitleUrl.value, success: () => uni.showToast({ title: '链接已复制', icon: 'none' }) })
}
function downloadSubtitle() {
  if (!subtitleUrl.value) return
  uni.showLoading({ title: '下载中…' })
  uni.downloadFile({
    url: subtitleUrl.value,
    success: (res: any) => {
      uni.hideLoading()
      if (res.statusCode !== 200) { uni.showToast({ title: '下载失败', icon: 'none' }); return }
      uni.openDocument({
        filePath: res.tempFilePath, showMenu: true,
        fail: () => { uni.setClipboardData({ data: subtitleUrl.value }); uni.showToast({ title: '暂不支持预览，已复制链接', icon: 'none' }) }
      })
    },
    fail: () => { uni.hideLoading(); uni.showToast({ title: '下载失败', icon: 'none' }) }
  })
}

function goBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/index/index' })
}

onLoad((query) => {
  courseId.value = Number((query && query.courseId) || 0)
  const lessonParam = Number((query && query.lessonId) || 0)
  explicitLesson = lessonParam > 0
  currentLessonId.value = lessonParam
  loadCourse()
})
</script>

<style lang="scss" scoped>
.player-page { position: relative; width: 100vw; height: 100vh; background-color: #000000; overflow: hidden; }
.player-video { width: 100%; height: 100%; }
.player-video-ph { display: flex; align-items: center; justify-content: center; background: radial-gradient(circle at 50% 45%, #1c2530 0%, #000000 75%); }
.player-empty-text { font-size: 30rpx; color: rgba(255, 255, 255, 0.7); }

.player-top { position: absolute; top: 0; left: 0; right: 0; z-index: 20; background: linear-gradient(180deg, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0) 100%); }
.player-top-inner { display: flex; align-items: center; padding: 0 24rpx; }
.pt-back { width: 72rpx; height: 72rpx; display: flex; align-items: center; justify-content: center; }
.pt-back-icon { font-size: 44rpx; color: #FFFFFF; }
.pt-info { flex: 1; display: flex; flex-direction: column; margin-left: 8rpx; overflow: hidden; }
.pt-title { font-size: 30rpx; font-weight: 700; color: #FFFFFF; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pt-lesson { font-size: 24rpx; color: rgba(255, 255, 255, 0.8); margin-top: 4rpx; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pt-speed { padding: 8rpx 24rpx; border-radius: 28rpx; background: rgba(255, 255, 255, 0.18); }
.pt-speed-text { font-size: 26rpx; color: #FFFFFF; }

.catalog-btn { position: absolute; right: 24rpx; bottom: 200rpx; z-index: 20; padding: 16rpx 28rpx; border-radius: 32rpx; background: rgba(255, 255, 255, 0.18); }
.catalog-btn-text { font-size: 26rpx; color: #FFFFFF; }

.speed-btn { position: absolute; right: 24rpx; bottom: 112rpx; z-index: 20; min-width: 96rpx; padding: 16rpx 24rpx; border-radius: 32rpx; background: rgba(255, 255, 255, 0.18); display: flex; align-items: center; justify-content: center; }
.speed-btn-text { font-size: 26rpx; color: #FFFFFF; font-weight: 600; }

.speed-mask { position: absolute; top: 0; left: 0; right: 0; bottom: 0; z-index: 45; background: rgba(0, 0, 0, 0.5); }
.speed-sheet { position: absolute; left: 0; right: 0; bottom: 0; z-index: 46; background-color: $edu-surface; border-radius: 32rpx 32rpx 0 0; padding: 40rpx 32rpx calc(40rpx + env(safe-area-inset-bottom)); box-sizing: border-box; }
.speed-sheet-title { display: block; font-size: 32rpx; font-weight: 700; color: $edu-text-primary; margin-bottom: 28rpx; }
.speed-options { display: flex; flex-wrap: wrap; }
.speed-opt { width: 25%; box-sizing: border-box; margin-bottom: 20rpx; display: flex; align-items: center; justify-content: center; }
.speed-opt-text { font-size: 30rpx; color: $edu-text-secondary; padding: 16rpx 32rpx; border-radius: 40rpx; background-color: $edu-surface-variant; }
.speed-opt-active .speed-opt-text { color: #FFFFFF; font-weight: 700; @include eduBrandGradient; }

.catalog-mask { position: absolute; top: 0; left: 0; right: 0; bottom: 0; z-index: 40; background: rgba(0, 0, 0, 0.5); }
.catalog-drawer {
  position: absolute; left: 0; right: 0; bottom: 0; z-index: 41; max-height: 65vh;
  background-color: $edu-surface; border-radius: 32rpx 32rpx 0 0;
  padding: 32rpx 32rpx calc(40rpx + env(safe-area-inset-bottom)); box-sizing: border-box;
}
.drawer-title { display: block; font-size: 34rpx; font-weight: 700; color: $edu-text-primary; margin-bottom: 16rpx; }
.drawer-chapter { margin-bottom: 16rpx; }
.drawer-chapter-title { display: block; font-size: 28rpx; font-weight: 600; color: $edu-text-secondary; margin: 12rpx 0; }
.drawer-lesson { display: flex; align-items: center; justify-content: space-between; padding: 20rpx 16rpx; border-radius: 16rpx; }
.drawer-lesson-active { background-color: rgba(54, 119, 239, 0.10); }
.drawer-lesson-active .drawer-lesson-title { color: #3677EF; font-weight: 600; }
.drawer-lesson-title { flex: 1; min-width: 0; font-size: 28rpx; color: $edu-text-primary; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.drawer-lesson-lock { font-size: 24rpx; color: $edu-text-hint; margin-left: 16rpx; flex-shrink: 0; }
.drawer-lesson-duration { font-size: 24rpx; color: $edu-text-hint; margin-left: 16rpx; flex-shrink: 0; }

.lock-wrap { position: absolute; top: 0; left: 0; right: 0; bottom: 0; z-index: 15; background: rgba(0, 0, 0, 0.78); display: flex; align-items: center; justify-content: center; }
.lock-card { display: flex; flex-direction: column; align-items: center; padding: 0 60rpx; }
.lock-icon { font-size: 96rpx; }
.lock-title { font-size: 34rpx; font-weight: 700; color: #FFFFFF; margin-top: 24rpx; text-align: center; }
.lock-sub { font-size: 26rpx; color: rgba(255, 255, 255, 0.7); margin-top: 16rpx; text-align: center; }
.lock-buy { margin-top: 40rpx; padding: 24rpx 72rpx; border-radius: 48rpx; @include eduBrandGradient; }
.lock-buy-text { font-size: 32rpx; font-weight: 700; color: #FFFFFF; }

.ai-summary-btn { position: absolute; right: 24rpx; bottom: 288rpx; z-index: 20; padding: 16rpx 28rpx; border-radius: 32rpx; background: rgba(54, 119, 239, 0.85); }
.ai-summary-btn-text { font-size: 26rpx; color: #FFFFFF; font-weight: 600; }

.ai-subtitle-btn { position: absolute; right: 24rpx; bottom: 376rpx; z-index: 20; padding: 16rpx 28rpx; border-radius: 32rpx; background: rgba(0, 176, 192, 0.85); }
.ai-subtitle-btn-text { font-size: 26rpx; color: #FFFFFF; font-weight: 600; }

.sum-mask { position: absolute; top: 0; left: 0; right: 0; bottom: 0; z-index: 40; background: rgba(0, 0, 0, 0.5); }
.sum-sheet {
  position: absolute; left: 0; right: 0; bottom: 0; z-index: 41; max-height: 70vh;
  background-color: $edu-surface; border-radius: 32rpx 32rpx 0 0;
  padding: 32rpx 32rpx calc(40rpx + env(safe-area-inset-bottom)); box-sizing: border-box;
}
.sum-head { display: flex; align-items: center; justify-content: space-between; }
.sum-title { font-size: 34rpx; font-weight: 700; color: $edu-text-primary; }
.sum-close { font-size: 36rpx; color: $edu-text-hint; padding: 0 12rpx; }
.sum-meta { display: block; font-size: 24rpx; color: $edu-text-hint; margin-top: 12rpx; }
.sum-text { display: block; font-size: 30rpx; color: $edu-text-primary; line-height: 1.7; margin-top: 24rpx; white-space: pre-wrap; }
.sub-actions { display: flex; flex-wrap: wrap; margin-top: 24rpx; }
.sub-btn { height: 68rpx; padding: 0 28rpx; border-radius: 34rpx; background-color: $edu-surface-variant; display: flex; align-items: center; justify-content: center; margin: 0 16rpx 12rpx 0; }
.sub-btn-primary { @include eduBrandGradient; }
.sub-btn-text { font-size: 26rpx; color: $edu-text-secondary; }
.sub-btn-primary-text { font-size: 26rpx; color: #FFFFFF; font-weight: 600; }
</style>