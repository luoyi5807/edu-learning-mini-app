<template>
  <view class="course-detail-page" :class="themeClass">
    <view class="nav-bar" :style="{ paddingTop: statusBarHeight + 'px' }">
      <view class="nav-bar-inner" :style="{ height: navContentHeight + 'px', paddingRight: capsuleGap + 'px' }">
        <view class="nav-back" @tap="goBack"><text class="back-icon">←</text></view>
        <text class="nav-title">课程详情</text>
        <view class="nav-ask" @tap="askAixing">
          <view class="nav-ask-avatar"><text class="nav-ask-avatar-emoji">✦</text></view>
          <text class="nav-ask-text">问阿星</text>
        </view>
      </view>
    </view>

    <LoadingState v-if="state === 'loading'" text="正在加载课程…" />
    <ErrorState v-else-if="state === 'error'" text="课程加载失败" @retry="loadDetail" />
    <block v-else-if="course">
      <scroll-view class="detail-scroll" scroll-y>
        <view class="nav-placeholder" :style="{ height: (statusBarHeight + navContentHeight) + 'px' }"></view>
        <view class="cover-wrap">
          <image v-if="resolveFileUrl(course.coverUrl)" class="cover" :src="resolveFileUrl(course.coverUrl)" mode="aspectFill" />
          <view v-else class="cover cover-ph"></view>
        </view>

        <view class="info-card">
          <text class="course-title">{{ course.title }}</text>
          <view class="interact-row">
            <view class="interact-item" @tap="handleLike">
              <text class="interact-icon" :class="{ 'interact-liked': course.isLiked }">{{ course.isLiked ? '♥' : '♡' }}</text>
              <text class="interact-num">{{ formatCount(course.likeCount || 0) }}</text>
            </view>
            <view class="interact-item" @tap="handleFavorite">
              <text class="interact-icon" :class="{ 'interact-faved': course.isFavorited }">{{ course.isFavorited ? '⚑' : '⚐' }}</text>
              <text class="interact-num">收藏</text>
            </view>
          </view>
          <view class="type-tag"><text class="type-tag-text">长视频</text></view>
          <view class="rating-line">
            <text class="rating-score">{{ (course.averageScore || 0).toFixed(1) }} 分</text>
            <text class="rating-dot">·</text>
            <text class="rating-text">{{ course.ratingCount || 0 }} 人评价</text>
            <text class="rating-dot">·</text>
            <text class="rating-text">{{ formatCount(course.viewCount || 0) }} 人看过</text>
          </view>
        </view>

        <!-- 发布者卡片 -->
        <view class="publisher-card" v-if="publisher">
          <text class="publisher-label">发布者</text>
          <view class="publisher-row">
            <view class="publisher-avatar">
              <image v-if="publisher.avatar" class="publisher-avatar-img" :src="publisher.avatar" mode="aspectFill" />
              <text v-else class="publisher-avatar-char">{{ charOf(publisher.nickName) }}</text>
            </view>
            <view class="publisher-info">
              <text class="publisher-name">{{ publisher.nickName }}</text>
              <text class="publisher-meta">{{ formatCount(publisher.fansCount || 0) }} 粉丝</text>
            </view>
            <view class="follow-btn" :class="{ 'follow-btn-active': publisher.isFollowing }" @tap="toggleFollow">
              <text class="follow-btn-text">{{ publisher.isFollowing ? '已关注' : '+ 关注' }}</text>
            </view>
          </view>
          <text class="publisher-bio" v-if="publisher.remark">{{ publisher.remark }}</text>
        </view>

        <view class="section">
          <text class="section-title">课程简介</text>
          <text class="section-desc">{{ course.description || '暂无简介' }}</text>
          <view class="like-line" v-if="course.likeCount">
            <text class="like-heart">♥</text>
            <text class="like-text">已有 {{ formatCount(course.likeCount) }} 人点赞</text>
          </view>
        </view>

        <view class="tabs">
          <view class="tab-item" :class="{ 'tab-item-active': activeTab === 'catalog' }" @tap="activeTab = 'catalog'">
            <text class="tab-text">目录</text>
            <view class="tab-underline" v-if="activeTab === 'catalog'"></view>
          </view>
          <view class="tab-item" :class="{ 'tab-item-active': activeTab === 'rating' }" @tap="switchToRating">
            <text class="tab-text">评价</text>
            <view class="tab-underline" v-if="activeTab === 'rating'"></view>
          </view>
        </view>

        <view class="catalog" v-if="activeTab === 'catalog'">
          <view class="chapter" v-for="(ch, ci) in course.chapters" :key="ch.chapterId">
            <view class="chapter-head">
              <text class="chapter-title">{{ ch.title }}</text>
              <text class="chapter-count">{{ (ch.lessons || []).length }} 节</text>
            </view>
            <view class="lesson" v-for="(ls, li) in ch.lessons" :key="ls.lessonId" @tap="playLesson(ci, li, ls)">
              <text class="lesson-play-glyph" :class="{ 'lesson-play-locked': isLessonLocked(ci, li) }">{{ isLessonLocked(ci, li) ? '🔒' : '▶' }}</text>
              <text class="lesson-title">{{ ls.title }}</text>
              <text class="lesson-trial" v-if="isTrialLesson(ci, li)">试看</text>
              <text class="lesson-done" v-if="ls.isFinished">✓</text>
              <text class="lesson-duration" v-if="ls.duration">{{ formatDuration(ls.duration) }}</text>
            </view>
          </view>
        </view>

        <view class="rating-panel" v-else>
          <!-- 我的评价 -->
          <view class="my-rating">
            <view class="mr-head">
              <text class="mr-title">我的评价</text>
              <view class="star-picker">
                <text v-for="i in 5" :key="i" class="star" :class="{ 'star-on': myScore >= i }" @tap="pickStar(i)">★</text>
              </view>
            </view>
            <text class="star-hint" v-if="myScore">已选 {{ myScore }} 星，点星星可修改</text>
            <view class="mr-edit">
              <view class="mr-input-wrap">
                <textarea class="my-rating-input" v-model="myContent" placeholder="说说你的学习感受…" placeholder-class="comment-ph" :maxlength="500" auto-height />
              </view>
              <view class="mr-publish" @tap="submitRating"><text class="mr-publish-text">{{ ratingSaving ? '提交中' : '发布' }}</text></view>
            </view>
          </view>

          <!-- 全部评价 -->
          <text class="all-rating-title">全部评价（{{ ratings.length }}）</text>
          <EmptyState v-if="ratings.length === 0" text="还没有评价" />
          <view class="rating-item" v-for="r in ratings" :key="r.ratingId">
            <view class="rating-avatar">
              <image v-if="r.avatar" class="rating-avatar-img" :src="r.avatar" mode="aspectFill" />
              <text v-else class="rating-avatar-char">{{ charOf(r.nickName) }}</text>
            </view>
            <view class="rating-body">
              <view class="rating-head">
                <text class="rating-name">{{ r.nickName }}</text>
                <text class="rating-del" v-if="r.userId === myUserId" @tap="removeMyRating">删除</text>
              </view>
              <view class="rating-stars-line">
                <text v-for="i in 5" :key="i" class="r-star" :class="{ 'r-star-on': r.score >= i }">★</text>
              </view>
              <text class="rating-content" v-if="r.content">{{ r.content }}</text>
              <text class="rating-time">{{ r.createTime }}</text>
            </view>
          </view>
        </view>

        <view class="bottom-space"></view>
      </scroll-view>

      <view class="action-bar">
        <view class="ab-btn ab-note" @tap="handleNote"><text class="ab-note-text">📝 笔记</text></view>
        <block v-if="isPaid && !course.isJoined">
          <view class="ab-btn ab-cart" @tap="openCartDialog"><text class="ab-cart-text">🛒 购物车</text></view>
          <view class="ab-btn ab-buy" @tap="handleBuy"><text class="ab-buy-text">¥{{ priceText }} 立即购买</text></view>
        </block>
        <block v-else>
          <view class="ab-btn ab-join" :class="{ 'ab-joined': course.isJoined }" @tap="handleJoin">
            <text class="ab-join-text">{{ course.isJoined ? '已加入' : '加入学习' }}</text>
          </view>
          <view class="ab-btn ab-study" @tap="handleStudy"><text class="ab-study-text">开始学习</text></view>
        </block>
      </view>

      <!-- 记笔记弹层（与文章详情页同款） -->
      <view class="note-mask" v-if="showNote" @tap="closeNoteSheet"></view>
      <view class="note-sheet" v-if="showNote">
        <text class="note-sheet-title">记笔记</text>
        <text class="note-sheet-sub">来源：《{{ course.title }}》</text>
        <textarea class="note-textarea" v-model="noteContent" placeholder="记录本节要点…" placeholder-class="comment-ph" :maxlength="500" auto-height />
        <view class="note-actions">
          <text class="note-btn note-cancel" @tap="closeNoteSheet">取消</text>
          <text class="note-btn note-save" @tap="saveNote">{{ noteSaving ? '保存中…' : '保存' }}</text>
        </view>
      </view>

      <!-- 加入购物车弹层 -->
      <view class="cart-mask" v-if="showCartDialog" @tap="closeCartDialog"></view>
      <view class="cart-dialog" v-if="showCartDialog">
        <text class="cart-dialog-title">加入购物车</text>
        <text class="cart-dialog-name">《{{ course.title }}》</text>
        <text class="cart-dialog-desc">购买后解锁全部视频，可加入购物车与其他课程一起结算。</text>
        <view class="cart-dialog-price-row">
          <text class="cart-dialog-price-label">一口价</text>
          <text class="cart-dialog-price">¥{{ priceText }}</text>
        </view>
        <view class="cart-dialog-actions">
          <text class="cart-dialog-btn cart-cancel" @tap="closeCartDialog">再看看</text>
          <text class="cart-dialog-btn cart-confirm" @tap="confirmAddCart">{{ cartAdding ? '加入中…' : '加入购物车' }}</text>
        </view>
      </view>
    </block>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import LoadingState from '@/components/LoadingState.vue'
import ErrorState from '@/components/ErrorState.vue'
import EmptyState from '@/components/EmptyState.vue'
import { getCourseDetailApi, getCourseRatingsApi, getRatingInfoApi, rateCourseApi, removeCourseRatingApi, joinCourseApi, leaveCourseApi, purchaseCourseApi, formatDuration } from '@/api/course'
import { addCartApi } from '@/api/cart'
import { toggleLikeApi, toggleFavoriteApi } from '@/api/interaction'
import { resolveFileUrl, getUserPublicProfileApi, followUserApi, unfollowUserApi } from '@/api/user'
import { addNoteApi } from '@/api/notes'
import { useAuthStore } from '@/store/auth'
import { useTheme } from '@/composables/useTheme'
import type { CourseDetailDto, LessonDto, CourseRatingDto } from '@/types/course'

const { themeClass } = useTheme()
const auth = useAuthStore()
const myUserId = computed<number>(() => auth.state.user?.userId || 0)

const statusBarHeight = ref<number>(0)
const navContentHeight = ref<number>(44)
const capsuleGap = ref<number>(0)
const sysInfo = uni.getSystemInfoSync()
statusBarHeight.value = sysInfo.statusBarHeight || 0
// #ifdef MP-WEIXIN
const menuButton = uni.getMenuButtonBoundingClientRect()
if (menuButton) {
  navContentHeight.value = (menuButton.top - statusBarHeight.value) * 2 + menuButton.height
  capsuleGap.value = Math.max(0, sysInfo.windowWidth - menuButton.left) + 8
}
// #endif

const courseId = ref<number>(0)
const course = ref<CourseDetailDto | null>(null)
const publisher = ref<{ nickName: string; avatar: string; fansCount: number; remark: string; isFollowing: boolean } | null>(null)
const ratings = ref<CourseRatingDto[]>([])
const state = ref<'loading' | 'error' | 'ready'>('loading')
const activeTab = ref<'catalog' | 'rating'>('catalog')
const showNote = ref<boolean>(false)
const noteContent = ref<string>('')
const noteSaving = ref<boolean>(false)
const showCartDialog = ref<boolean>(false)
const cartAdding = ref<boolean>(false)
const myScore = ref<number>(0)
const myContent = ref<string>('')
const ratingSaving = ref<boolean>(false)

const isPaid = computed<boolean>(() => !!course.value && Number(course.value.price || 0) > 0)
const priceText = computed<string>(() => Number(course.value?.price || 0).toFixed(2))

function charOf(name: string): string { return (name || 'U').charAt(0) }
function formatCount(n: number): string { return n >= 10000 ? (n / 10000).toFixed(1) + '万' : String(n) }

/** 付费未购买时：首节（第一章第一节）可试看，其余锁定 */
function isTrialLesson(ci: number, li: number): boolean {
  return isPaid.value && !!course.value && !course.value.isJoined && ci === 0 && li === 0
}
function isLessonLocked(ci: number, li: number): boolean {
  return isPaid.value && !!course.value && !course.value.isJoined && !(ci === 0 && li === 0)
}

async function loadDetail() {
  state.value = 'loading'
  try {
    course.value = await getCourseDetailApi(courseId.value)
    state.value = 'ready'
    loadPublisher()
  } catch (e) {
    state.value = 'error'
  }
}

async function loadPublisher() {
  const authorId = course.value?.authorId
  if (!authorId) { publisher.value = null; return }
  try {
    const p = await getUserPublicProfileApi(authorId)
    publisher.value = {
      nickName: p.nickName,
      avatar: resolveFileUrl(p.avatar),
      fansCount: p.fansCount || 0,
      remark: p.remark || '',
      isFollowing: !!p.isFollowing
    }
  } catch (e) { /* 发布者卡片拉取失败静默隐藏 */ }
}

async function toggleFollow() {
  const p = publisher.value
  if (!p || !course.value?.authorId) return
  const target = course.value.authorId
  try {
    if (p.isFollowing) {
      await unfollowUserApi(target)
      publisher.value = { ...p, isFollowing: false, fansCount: Math.max(0, p.fansCount - 1) }
    } else {
      await followUserApi(target)
      publisher.value = { ...p, isFollowing: true, fansCount: p.fansCount + 1 }
    }
  } catch (e) { uni.showToast({ title: '操作失败', icon: 'none' }) }
}

async function switchToRating() {
  activeTab.value = 'rating'
  await refreshRatings()
}

async function refreshRatings() {
  try {
    ratings.value = await getCourseRatingsApi(courseId.value)
    const info = await getRatingInfoApi(courseId.value)
    myScore.value = info.myScore || 0
    const mine = ratings.value.find((r) => r.userId === myUserId.value)
    myContent.value = mine ? (mine.content || '') : ''
  } catch (e) { /* ignore */ }
}

function pickStar(i: number) { myScore.value = i }

async function submitRating() {
  if (!myScore.value) { uni.showToast({ title: '请先选择星级', icon: 'none' }); return }
  if (ratingSaving.value) return
  ratingSaving.value = true
  try {
    await rateCourseApi(courseId.value, myScore.value, myContent.value.trim())
    uni.showToast({ title: '评价成功', icon: 'success' })
    await refreshRatings()
    if (course.value) {
      const info = await getRatingInfoApi(courseId.value)
      course.value = { ...course.value, averageScore: info.avgScore ?? course.value.averageScore, ratingCount: info.ratingCount }
    }
  } catch (e) { uni.showToast({ title: '评价失败', icon: 'none' }) }
  finally { ratingSaving.value = false }
}

function removeMyRating() {
  uni.showModal({
    title: '删除评价',
    content: '确定删除你的星级和文字评价吗？',
    success: async (res) => {
      if (!res.confirm) return
      try {
        await removeCourseRatingApi(courseId.value)
        myScore.value = 0
        myContent.value = ''
        await refreshRatings()
        uni.showToast({ title: '已删除', icon: 'none' })
      } catch (e) { uni.showToast({ title: '删除失败', icon: 'none' }) }
    }
  })
}

async function handleLike() {
  if (!course.value) return
  const before = course.value
  const liked = !before.isLiked
  course.value = { ...before, isLiked: liked, likeCount: (before.likeCount || 0) + (liked ? 1 : -1) }
  try { await toggleLikeApi(2, before.courseId, !!before.isLiked) }
  catch (e) { course.value = before; uni.showToast({ title: '操作失败', icon: 'none' }) }
}

async function handleFavorite() {
  if (!course.value) return
  const before = course.value
  const faved = !before.isFavorited
  course.value = { ...before, isFavorited: faved, favoriteCount: (before.favoriteCount || 0) + (faved ? 1 : -1) }
  try {
    await toggleFavoriteApi(2, before.courseId, !!before.isFavorited)
    uni.showToast({ title: faved ? '已收藏' : '已取消收藏', icon: 'none' })
  } catch (e) { course.value = before }
}

async function handleJoin() {
  if (!course.value) return
  const before = course.value
  const joined = !before.isJoined
  // 付费课程购买后不支持退出：点“已加入”不触发 quit，直接给准确提示
  if (!joined && isPaid.value) {
    uni.showToast({ title: '已购课程不支持退出', icon: 'none' })
    return
  }
  course.value = { ...before, isJoined: joined }
  try {
    if (joined) await joinCourseApi(before.courseId)
    else await leaveCourseApi(before.courseId)
    uni.showToast({ title: joined ? '已加入学习' : '已退出', icon: 'none' })
  } catch (e) {
    // 失败回滚状态；后端真实报错（如“已购课程不支持退出”）已由 request 统一 toast，这里不再覆盖
    course.value = before
  }
}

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
        course.value = { ...course.value!, isJoined: true, videoLocked: false }
        uni.showToast({ title: '购买成功', icon: 'success' })
      } catch (e) { uni.showToast({ title: '购买失败', icon: 'none' }) }
      finally { uni.hideLoading() }
    }
  })
}

function firstLesson(): { ci: number; li: number; ls: LessonDto } | null {
  if (!course.value) return null
  for (let ci = 0; ci < course.value.chapters.length; ci++) {
    const lessons = course.value.chapters[ci].lessons
    if (lessons && lessons.length) return { ci, li: 0, ls: lessons[0] }
  }
  return null
}
function handleStudy() {
  const f = firstLesson()
  if (f) playLesson(f.ci, f.li, f.ls)
  else uni.showToast({ title: '暂无小节', icon: 'none' })
}
function playLesson(ci: number, li: number, ls: LessonDto) {
  if (isLessonLocked(ci, li)) {
    uni.showModal({
      title: '需要购买',
      content: '本节为付费内容，购买课程后即可观看全部视频。',
      confirmText: '立即购买',
      success: (res) => { if (res.confirm) handleBuy() }
    })
    return
  }
  uni.navigateTo({ url: `/pages-sub/player/player?courseId=${courseId.value}&lessonId=${ls.lessonId}` })
}

function handleNote() {
  if (!course.value) return
  noteContent.value = ''
  showNote.value = true
}
function closeNoteSheet() { showNote.value = false }
async function saveNote() {
  const text = noteContent.value.trim()
  if (!text) { uni.showToast({ title: '请输入内容', icon: 'none' }); return }
  if (noteSaving.value || !course.value) return
  noteSaving.value = true
  try {
    await addNoteApi({ sourceType: 2, sourceId: course.value.courseId, sourceTitle: course.value.title, title: '《' + course.value.title + '》笔记', content: text })
    uni.showToast({ title: '已保存到笔记本', icon: 'success' })
    showNote.value = false
  } catch (e) {
    uni.showToast({ title: '保存失败', icon: 'none' })
  } finally {
    noteSaving.value = false
  }
}

function goBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/index/index' })
}

/* 问阿星：进入助手并预选本课程（问这门课程） */
function askAixing() {
  if (!course.value) return
  const t = encodeURIComponent(course.value.title)
  uni.navigateTo({ url: `/pages-sub/agent/assistant?from=course&courseId=${course.value.courseId}&courseTitle=${t}` })
}

function openCartDialog() {
  if (!course.value) return
  showCartDialog.value = true
}
function closeCartDialog() { showCartDialog.value = false }
async function confirmAddCart() {
  if (!course.value || cartAdding.value) return
  cartAdding.value = true
  try {
    const r = await addCartApi(course.value.courseId)
    uni.showToast({ title: r && r.alreadyExists ? '已在购物车' : '已加入购物车', icon: 'success' })
    showCartDialog.value = false
  } catch (e) {
    // 免费课/已拥有/未审核等业务错误由 request 统一 toast，此处保持弹层供用户查看
  } finally {
    cartAdding.value = false
  }
}

onLoad((query) => {
  courseId.value = Number((query && query.courseId) || 0)
  loadDetail()
})
</script>

<style lang="scss" scoped>
.course-detail-page { position: relative; min-height: 100vh; background-color: $edu-bg; }
.nav-bar { position: fixed; top: 0; left: 0; right: 0; z-index: 99; background: var(--edu-surface); box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.06); }
.nav-bar-inner { display: flex; align-items: center; padding-left: 16rpx; }
.nav-back { width: 72rpx; height: 72rpx; display: flex; align-items: center; justify-content: center; }
.back-icon { font-size: 44rpx; color: $edu-text-primary; }
.nav-title { flex: 1; font-size: 40rpx; font-weight: 700; color: $edu-text-primary; margin-left: 8rpx; }
.nav-ask { display: flex; align-items: center; }
.nav-ask-avatar { width: 48rpx; height: 48rpx; border-radius: 50%; @include eduBrandGradient; display: flex; align-items: center; justify-content: center; margin-right: 8rpx; }
.nav-ask-avatar-emoji { font-size: 26rpx; color: #FFFFFF; }
.nav-ask-text { font-size: 30rpx; font-weight: 600; color: $edu-primary; }

.nav-placeholder { width: 100%; }
.detail-scroll { position: absolute; top: 0; left: 0; right: 0; bottom: 0; }
.cover-wrap { width: 100%; height: 440rpx; }
.cover { width: 100%; height: 440rpx; }
.cover-ph { background: linear-gradient(135deg, #DCE8FF 0%, #3677EF 100%); }

.info-card { margin: -40rpx 24rpx 0; padding: 32rpx; border-radius: 28rpx; background-color: $edu-surface; box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.05); position: relative; }
.course-title { display: block; font-size: 40rpx; font-weight: 800; color: $edu-text-primary; line-height: 1.35; }
.interact-row { display: flex; align-items: center; margin-top: 20rpx; }
.interact-item { display: flex; align-items: center; margin-right: 48rpx; }
.interact-icon { font-size: 36rpx; color: $edu-text-secondary; margin-right: 8rpx; }
.interact-liked { color: #FF4D6A; }
.interact-faved { color: $edu-accent-yellow; }
.interact-num { font-size: 28rpx; color: $edu-text-secondary; }
.type-tag { display: inline-block; margin-top: 20rpx; padding: 8rpx 20rpx; border-radius: 12rpx; background-color: rgba(0, 176, 192, 0.12); }
.type-tag-text { font-size: 24rpx; color: $edu-accent-teal; font-weight: 600; }
.rating-line { display: flex; align-items: center; margin-top: 20rpx; }
.rating-score, .rating-text { font-size: 28rpx; color: $edu-text-secondary; }
.rating-dot { font-size: 28rpx; color: $edu-text-hint; margin: 0 12rpx; }

/* 发布者卡片 */
.publisher-card { margin: 24rpx 24rpx 0; padding: 32rpx; border-radius: 28rpx; background-color: $edu-surface; box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.05); }
.publisher-label { display: block; font-size: 30rpx; font-weight: 700; color: $edu-text-primary; margin-bottom: 20rpx; }
.publisher-row { display: flex; align-items: center; }
.publisher-avatar { width: 96rpx; height: 96rpx; border-radius: 50%; overflow: hidden; background-color: $edu-primary-container; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.publisher-avatar-img { width: 100%; height: 100%; }
.publisher-avatar-char { font-size: 40rpx; font-weight: 700; color: #0C2C6B; }
.publisher-info { flex: 1; margin: 0 20rpx; }
.publisher-name { display: block; font-size: 32rpx; font-weight: 700; color: $edu-text-primary; }
.publisher-meta { display: block; font-size: 24rpx; color: $edu-text-secondary; margin-top: 8rpx; }
.follow-btn { padding: 14rpx 32rpx; border-radius: 40rpx; @include eduBrandGradient; flex-shrink: 0; }
.follow-btn-active { background: $edu-surface-variant; border: 2rpx solid $edu-outline; }
.follow-btn-text { font-size: 26rpx; font-weight: 600; color: #FFFFFF; }
.follow-btn-active .follow-btn-text { color: $edu-text-secondary; }
.publisher-bio { display: block; font-size: 28rpx; color: $edu-text-secondary; line-height: 1.6; margin-top: 20rpx; }

.section { margin: 32rpx 24rpx 0; padding: 32rpx; border-radius: 28rpx; @include eduSurfaceWash; }
.section-title { display: block; font-size: 34rpx; font-weight: 700; color: $edu-text-primary; margin-bottom: 16rpx; }
.section-desc { display: block; font-size: 30rpx; color: $edu-text-secondary; line-height: 1.6; }
.like-line { display: flex; align-items: center; margin-top: 24rpx; }
.like-heart { font-size: 30rpx; color: $edu-primary; margin-right: 12rpx; }
.like-text { font-size: 28rpx; color: $edu-text-secondary; }

.tabs { display: flex; align-items: center; margin: 32rpx 24rpx 0; padding: 0 8rpx; border-bottom: 2rpx solid $edu-divider; }
.tab-item { position: relative; flex: 1; display: flex; flex-direction: column; align-items: center; padding-bottom: 20rpx; }
.tab-text { font-size: 30rpx; color: $edu-text-secondary; }
.tab-item-active .tab-text { font-size: 32rpx; font-weight: 700; color: $edu-primary; }
.tab-underline { position: absolute; bottom: 0; width: 56rpx; height: 6rpx; border-radius: 3rpx; background: $edu-primary; }

.catalog { margin: 8rpx 24rpx 0; }
.chapter { padding-top: 24rpx; }
.chapter-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8rpx; }
.chapter-title { font-size: 32rpx; font-weight: 700; color: $edu-text-primary; }
.chapter-count { font-size: 26rpx; color: $edu-text-hint; }
.lesson { display: flex; align-items: center; padding: 28rpx 8rpx; border-bottom: 2rpx solid $edu-divider; }
.lesson-play-glyph { font-size: 24rpx; color: $edu-primary; margin-right: 20rpx; }
.lesson-play-locked { font-size: 24rpx; color: $edu-text-hint; }
.lesson-title { flex: 1; font-size: 30rpx; color: $edu-text-primary; }
.lesson-trial { font-size: 22rpx; color: #FFFFFF; background-color: $edu-accent-coral; padding: 4rpx 16rpx; border-radius: 8rpx; margin-right: 16rpx; }
.lesson-done { font-size: 28rpx; color: $edu-primary; margin-right: 16rpx; }
.lesson-duration { font-size: 26rpx; color: $edu-text-hint; }

/* 评价面板 */
.rating-panel { margin: 24rpx 24rpx 0; }
.my-rating { padding: 32rpx; border-radius: 28rpx; background-color: $edu-surface; box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.05); }
.mr-head { display: flex; align-items: center; justify-content: space-between; }
.mr-title { font-size: 32rpx; font-weight: 700; color: $edu-text-primary; }
.star-picker { display: flex; align-items: center; }
.star { font-size: 48rpx; color: $edu-text-hint; margin-left: 12rpx; }
.star-on { color: $edu-accent-yellow; }
.star-hint { display: block; font-size: 24rpx; color: $edu-text-hint; margin-top: 16rpx; }
.mr-edit { display: flex; align-items: flex-end; margin-top: 20rpx; }
.mr-input-wrap { flex: 1; width: 0; min-width: 0; margin-right: 20rpx; }
.my-rating-input { width: 100%; min-height: 120rpx; max-height: 240rpx; padding: 20rpx 24rpx; box-sizing: border-box; border-radius: 20rpx; border: 2rpx solid $edu-outline; background-color: $edu-surface; font-size: 30rpx; color: $edu-text-primary; line-height: 1.6; }
.mr-publish { flex-shrink: 0; width: 150rpx; height: 88rpx; border-radius: 44rpx; @include eduBrandGradient; display: flex; align-items: center; justify-content: center; }
.mr-publish-text { font-size: 30rpx; font-weight: 600; color: #FFFFFF; }

.all-rating-title { display: block; font-size: 32rpx; font-weight: 700; color: $edu-text-primary; margin: 32rpx 8rpx 8rpx; }
.rating-item { display: flex; align-items: flex-start; padding: 24rpx 8rpx; border-bottom: 2rpx solid $edu-divider; }
.rating-avatar { width: 72rpx; height: 72rpx; border-radius: 50%; overflow: hidden; background-color: $edu-primary-container; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.rating-avatar-img { width: 100%; height: 100%; }
.rating-avatar-char { font-size: 28rpx; font-weight: 700; color: #0C2C6B; }
.rating-body { flex: 1; margin-left: 20rpx; }
.rating-head { display: flex; align-items: center; justify-content: space-between; }
.rating-name { font-size: 30rpx; font-weight: 600; color: $edu-text-primary; }
.rating-del { font-size: 26rpx; color: $edu-accent-coral; }
.rating-stars-line { display: flex; align-items: center; margin-top: 8rpx; }
.r-star { font-size: 28rpx; color: $edu-text-hint; margin-right: 6rpx; }
.r-star-on { color: $edu-accent-yellow; }
.rating-content { display: block; font-size: 30rpx; color: $edu-text-primary; line-height: 1.5; margin-top: 12rpx; }
.rating-time { display: block; font-size: 24rpx; color: $edu-text-hint; margin-top: 10rpx; }

.bottom-space { height: calc(180rpx + env(safe-area-inset-bottom)); }

.action-bar {
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 100;
  display: flex; align-items: center;
  background-color: $edu-surface; border-top: 2rpx solid $edu-divider;
  padding: 16rpx 24rpx calc(16rpx + env(safe-area-inset-bottom));
}
.ab-btn { display: flex; align-items: center; justify-content: center; height: 88rpx; border-radius: 44rpx; }
.ab-note { width: 160rpx; margin-right: 20rpx; background-color: $edu-surface-variant; }
.ab-note-text { font-size: 28rpx; color: $edu-text-secondary; }
.ab-join { flex: 1; margin-right: 20rpx; border: 2rpx solid $edu-primary; background-color: transparent; }
.ab-join-text { font-size: 30rpx; font-weight: 600; color: $edu-primary; }
.ab-joined { background-color: $edu-surface-variant; border-color: $edu-outline; .ab-join-text { color: $edu-text-secondary; } }
.ab-study { flex: 1; @include eduBrandGradient; }
.ab-study-text { font-size: 30rpx; font-weight: 600; color: #FFFFFF; }
.ab-buy { flex: 1; @include eduBrandGradient; }
.ab-buy-text { font-size: 30rpx; font-weight: 600; color: #FFFFFF; }
.ab-cart { width: 150rpx; margin-right: 20rpx; background-color: $edu-surface-variant; }
.ab-cart-text { font-size: 28rpx; color: $edu-text-secondary; }

/* ===== 加入购物车弹层 ===== */
.cart-mask { position: fixed; top: 0; left: 0; right: 0; bottom: 0; z-index: 210; background: rgba(0, 0, 0, 0.45); }
.cart-dialog {
  position: fixed; left: 60rpx; right: 60rpx; top: 50%; transform: translateY(-50%);
  z-index: 211; background-color: $edu-surface; border-radius: 28rpx;
  padding: 44rpx 40rpx 36rpx; box-shadow: 0 16rpx 48rpx rgba(0, 0, 0, 0.18);
}
.cart-dialog-title { display: block; font-size: 38rpx; font-weight: 800; color: $edu-text-primary; }
.cart-dialog-name { display: block; font-size: 30rpx; color: $edu-text-primary; margin-top: 24rpx; }
.cart-dialog-desc { display: block; font-size: 26rpx; color: $edu-text-secondary; line-height: 1.6; margin-top: 12rpx; }
.cart-dialog-price-row { display: flex; align-items: baseline; margin-top: 28rpx; }
.cart-dialog-price-label { font-size: 26rpx; color: $edu-text-secondary; margin-right: 16rpx; }
.cart-dialog-price { font-size: 44rpx; font-weight: 800; color: $edu-accent-coral; }
.cart-dialog-actions { display: flex; align-items: center; justify-content: flex-end; margin-top: 40rpx; }
.cart-dialog-btn { font-size: 30rpx; padding: 16rpx 36rpx; margin-left: 20rpx; }
.cart-cancel { color: $edu-text-secondary; }
.cart-confirm { color: $edu-accent-coral; font-weight: 700; }
</style>