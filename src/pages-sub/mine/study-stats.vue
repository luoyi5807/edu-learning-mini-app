<template>
  <view class="stats-page" :class="themeClass">
    <!-- 固定顶部栏 -->
    <view class="nav-bar" :class="{ 'nav-bar-opaque': navBarOpaque }" :style="{ paddingTop: statusBarHeight + 'px' }">
      <view class="nav-bar-inner" :style="{ height: navContentHeight + 'px' }">
        <view class="nav-back" @tap="goBack"><text class="back-icon">←</text></view>
        <text class="nav-title">学习数据</text>
      </view>
    </view>
    <view class="nav-placeholder" :style="{ height: (statusBarHeight + navContentHeight) + 'px' }"></view>

    <!-- 顶部 Tab：课程 / 阅读（点击滚动定位到对应区块） -->
    <view class="seg-tabs">
      <view class="seg-item" :class="{ 'seg-active': tab === 'course' }" @tap="switchTab('course')">
        <text class="seg-dot"></text><text class="seg-text">课程</text>
      </view>
      <view class="seg-item" :class="{ 'seg-active': tab === 'read' }" @tap="switchTab('read')">
        <text class="seg-dot"></text><text class="seg-text">阅读</text>
      </view>
    </view>

    <!-- ===== 课程区块 ===== -->
    <view id="sec-course" class="card">
      <text class="card-title">课程学习</text>
      <view class="stat-line">
        <view class="stat-cell">
          <text class="stat-cell-label">已完成</text>
          <view class="stat-cell-num"><text class="num">{{ stats.completedCourses }}</text><text class="unit">门</text></view>
        </view>
        <view class="stat-cell">
          <text class="stat-cell-label">在学</text>
          <view class="stat-cell-num"><text class="num">{{ stats.learningCourses }}</text><text class="unit">门</text></view>
        </view>
        <view class="stat-cell">
          <text class="stat-cell-label">累计时长</text>
          <view class="stat-cell-num"><text class="num">{{ stats.totalCourseMinutes }}</text><text class="unit">分</text></view>
        </view>
      </view>
    </view>

    <!-- 在学 / 已完成 切换 -->
    <view class="sub-seg">
      <text class="sub-seg-item" :class="{ 'sub-seg-active': courseSub === 'learning' }" @tap="switchCourseSub('learning')">在学</text>
      <text class="sub-seg-item" :class="{ 'sub-seg-active': courseSub === 'completed' }" @tap="switchCourseSub('completed')">已完成</text>
    </view>

    <view class="course-list">
      <LoadingState v-if="courseLoading" text="加载课程…" />
      <EmptyState v-else-if="courseList.length === 0" :text="courseSub === 'learning' ? '还没有在学课程' : '还没有完成的课程'" />
      <view class="course-item" v-for="c in courseList" :key="c.courseId" @tap="openCourse(c.courseId)">
        <view class="ci-cover-wrap">
          <image v-if="resolveFileUrl(c.coverUrl)" class="ci-cover" :src="resolveFileUrl(c.coverUrl)" mode="aspectFill" />
          <view v-else class="ci-cover ci-cover-ph"></view>
        </view>
        <view class="ci-body">
          <view class="ci-title-row">
            <text class="ci-title">{{ c.title }}</text>
            <text class="ci-tag" v-if="courseSub === 'completed'">已完成</text>
            <text class="ci-tag" v-else-if="!c.lastLessonTitle">已加入</text>
          </view>
          <view class="ci-progress-track"><view class="ci-progress-bar" :style="{ width: c.progressPercent + '%' }"></view></view>
          <block v-if="courseSub === 'learning'">
            <block v-if="c.lastLessonTitle">
              <text class="ci-meta">已完成 {{ c.finishedLessons }}/{{ c.totalLessons }} 小节</text>
              <text class="ci-sub">上次：{{ c.lastLessonTitle }}</text>
            </block>
            <text class="ci-sub" v-else>尚未开始学习</text>
          </block>
          <text class="ci-sub" v-else>共 {{ c.totalLessons }} 小节全部学完</text>
        </view>
        <text class="ci-arrow">›</text>
      </view>
    </view>

    <!-- ===== 阅读区块 ===== -->
    <view id="sec-read" class="card">
      <text class="card-title">阅读与笔记</text>
      <view class="stat-line">
        <view class="stat-cell">
          <text class="stat-cell-label">本周阅读</text>
          <view class="stat-cell-num"><text class="num">{{ stats.articleMinutesWeek }}</text><text class="unit">分</text></view>
        </view>
        <view class="stat-cell">
          <text class="stat-cell-label">本周篇数</text>
          <view class="stat-cell-num"><text class="num">{{ stats.readPostsWeek }}</text><text class="unit">篇</text></view>
        </view>
        <view class="stat-cell">
          <text class="stat-cell-label">笔记</text>
          <view class="stat-cell-num"><text class="num">{{ stats.noteCount }}</text><text class="unit">条</text></view>
        </view>
      </view>
      <text class="read-today">今日已读 {{ stats.readPostsToday }} 篇</text>
      <view class="link-row">
        <text class="link-btn" @tap="goHistory">阅读记录 ›</text>
        <text class="link-btn" @tap="goNotes">我的笔记 ›</text>
      </view>
    </view>

    <text class="foot-note">统计口径：课程播放 + 文章阅读，短视频不计；分钟按每天累计秒数四舍五入。</text>
  </view>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { onLoad, onShow, onPageScroll } from '@dcloudio/uni-app'
import LoadingState from '@/components/LoadingState.vue'
import EmptyState from '@/components/EmptyState.vue'
import { getStudyStatsApi, getLearnCoursesApi, type LearnCourseItem } from '@/api/study'
import { resolveFileUrl } from '@/api/user'
import { useTheme } from '@/composables/useTheme'

const { themeClass } = useTheme()

/* ===== 顶部栏高度 ===== */
const statusBarHeight = ref<number>(0)
const navContentHeight = ref<number>(44)
const sysInfo = uni.getSystemInfoSync()
statusBarHeight.value = sysInfo.statusBarHeight || 0
// #ifdef MP-WEIXIN
const menuButton = uni.getMenuButtonBoundingClientRect()
if (menuButton) navContentHeight.value = (menuButton.top - statusBarHeight.value) * 2 + menuButton.height
// #endif

const navBarOpaque = ref<boolean>(false)
onPageScroll((e) => { navBarOpaque.value = e.scrollTop > 40 })

/* ===== Tab 与数据 ===== */
const tab = ref<'course' | 'read'>('course')
const courseSub = ref<'learning' | 'completed'>('learning')

const stats = reactive({
  completedCourses: 0, learningCourses: 0, totalCourseMinutes: 0,
  articleMinutesWeek: 0, readPostsWeek: 0, noteCount: 0, readPostsToday: 0
})

const courseList = ref<LearnCourseItem[]>([])
const courseLoading = ref<boolean>(false)
// 分别缓存「在学 / 已完成」两份列表：切换时直接回填对应那份，
// 避免切回来时列表仍是另一分类留下的空数组（原共用 courseList + loadedSub 提前返回的 bug）
const courseListCache = reactive<Record<'learning' | 'completed', LearnCourseItem[] | null>>({ learning: null, completed: null })

async function loadStats() {
  const s = await getStudyStatsApi()
  stats.completedCourses = s.completedCourses
  stats.learningCourses = s.learningCourses
  stats.totalCourseMinutes = s.totalCourseMinutes
  stats.articleMinutesWeek = s.articleMinutesWeek
  stats.readPostsWeek = s.readPostsWeek
  stats.noteCount = s.noteCount
  stats.readPostsToday = s.readPostsToday
}

async function loadCourseList(force = false) {
  const sub = courseSub.value
  if (!force && courseListCache[sub]) { courseList.value = courseListCache[sub]!; return }
  courseLoading.value = true
  try {
    const list = await getLearnCoursesApi(sub)
    courseListCache[sub] = list
    courseList.value = list
  } catch (e) { /* request 已 toast */ }
  finally { courseLoading.value = false }
}

function switchTab(t: 'course' | 'read') {
  tab.value = t
  uni.pageScrollTo({ selector: t === 'course' ? '#sec-course' : '#sec-read', duration: 300 })
}
function switchCourseSub(s: 'learning' | 'completed') {
  if (courseSub.value === s) return
  courseSub.value = s
  loadCourseList()
}

function openCourse(id: number) { uni.navigateTo({ url: `/pages-sub/course/detail?courseId=${id}` }) }
function goHistory() { uni.navigateTo({ url: '/pages-sub/mine/history' }) }
function goNotes() { uni.navigateTo({ url: '/pages-sub/note/notes' }) }
function goBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/index/index' })
}

onLoad(() => { loadStats(); loadCourseList() })
onShow(() => {
  loadStats()
  courseListCache.learning = null; courseListCache.completed = null
  loadCourseList(true)
})
</script>

<style lang="scss" scoped>
.stats-page {
  min-height: 100vh; box-sizing: border-box; padding: 0 32rpx 60rpx;
  @include eduPageGradientStrong;
}
.nav-bar { position: fixed; top: 0; left: 0; right: 0; z-index: 99; background: transparent; transition: background-color 0.3s ease, box-shadow 0.3s ease; }
.nav-bar-opaque { background: var(--edu-surface); box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.06); }
.nav-bar-inner { display: flex; align-items: center; padding-left: 16rpx; }
.nav-back { width: 72rpx; height: 72rpx; display: flex; align-items: center; justify-content: center; }
.back-icon { font-size: 44rpx; color: $edu-text-primary; }
.nav-title { font-size: 40rpx; font-weight: 700; color: $edu-text-primary; margin-left: 8rpx; }

/* 顶部 Tab */
.seg-tabs { display: flex; align-items: center; margin-top: 28rpx; }
.seg-item { display: flex; align-items: center; margin-right: 48rpx; opacity: 0.55; }
.seg-dot { width: 16rpx; height: 16rpx; border-radius: 50%; background-color: $edu-text-hint; margin-right: 12rpx; }
.seg-text { font-size: 30rpx; color: $edu-text-secondary; }
.seg-active { opacity: 1; }
.seg-active .seg-dot { background-color: $edu-primary; }
.seg-active .seg-text { font-size: 32rpx; font-weight: 700; color: $edu-text-primary; }

/* 卡片 */
.card { margin-top: 28rpx; padding: 36rpx 32rpx; border-radius: 28rpx; background-color: $edu-surface; box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.04); }
.card-title { display: block; font-size: 34rpx; font-weight: 700; color: $edu-text-primary; }
.stat-line { display: flex; align-items: flex-start; margin-top: 32rpx; }
.stat-cell { flex: 1; }
.stat-cell-label { display: block; font-size: 26rpx; color: $edu-text-secondary; }
.stat-cell-num { display: flex; align-items: baseline; margin-top: 16rpx; }
.num { font-size: 56rpx; font-weight: 800; color: $edu-text-primary; line-height: 1; }
.unit { font-size: 26rpx; color: $edu-text-secondary; margin-left: 8rpx; }

/* 在学/已完成 小切换 */
.sub-seg { display: inline-flex; align-items: center; margin-top: 32rpx; padding: 6rpx; border-radius: 40rpx; background-color: $edu-surface-variant; }
.sub-seg-item { font-size: 28rpx; color: $edu-text-secondary; padding: 12rpx 40rpx; border-radius: 34rpx; }
.sub-seg-active { color: #FFFFFF; font-weight: 600; @include eduBrandGradient; }

/* 课程列表 */
.course-list { margin-top: 24rpx; }
.course-item { display: flex; align-items: center; padding: 24rpx; margin-bottom: 20rpx; border-radius: 24rpx; background-color: $edu-surface; box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.04); }
.ci-cover-wrap { width: 150rpx; height: 100rpx; border-radius: 14rpx; overflow: hidden; flex-shrink: 0; }
.ci-cover { width: 100%; height: 100%; }
.ci-cover-ph { background: linear-gradient(135deg, #DCE8FF 0%, #3677EF 100%); }
.ci-body { flex: 1; min-width: 0; margin: 0 24rpx; }
.ci-title-row { display: flex; align-items: center; }
.ci-title { font-size: 32rpx; font-weight: 700; color: $edu-text-primary; flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.ci-tag { font-size: 22rpx; color: $edu-primary; background-color: $edu-primary-container; padding: 4rpx 16rpx; border-radius: 10rpx; margin-left: 12rpx; flex-shrink: 0; }
/* 细进度条 */
.ci-progress-track { height: 8rpx; border-radius: 4rpx; background-color: $edu-surface-variant; overflow: hidden; margin-top: 16rpx; }
.ci-progress-bar { height: 100%; background: $edu-primary; border-radius: 4rpx; }
.ci-meta { display: block; font-size: 26rpx; color: $edu-text-secondary; margin-top: 12rpx; }
.ci-sub { display: block; font-size: 24rpx; color: $edu-text-hint; margin-top: 8rpx; }
.ci-arrow { font-size: 40rpx; color: $edu-text-hint; flex-shrink: 0; }

/* 阅读卡 */
.read-today { display: block; font-size: 26rpx; color: $edu-text-secondary; margin-top: 32rpx; }
.link-row { display: flex; align-items: center; margin-top: 24rpx; }
.link-btn { font-size: 30rpx; color: $edu-primary; margin-right: 48rpx; }
.foot-note { display: block; font-size: 22rpx; color: $edu-text-hint; line-height: 1.6; margin-top: 32rpx; padding: 0 8rpx; }
</style>