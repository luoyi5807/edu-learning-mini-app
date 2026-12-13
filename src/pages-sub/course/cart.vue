<template>
  <view class="cart-page" :class="themeClass">
    <view class="nav-bar" :style="{ paddingTop: statusBarHeight + 'px' }">
      <view class="nav-bar-inner" :style="{ height: navContentHeight + 'px', paddingRight: capsuleGap + 'px' }">
        <view class="nav-back" @tap="goBack"><text class="back-icon">←</text></view>
        <text class="nav-title">购物车</text>
        <view class="nav-right"></view>
      </view>
    </view>
    <view class="nav-placeholder" :style="{ height: (statusBarHeight + navContentHeight) + 'px' }"></view>

    <LoadingState v-if="loading" text="加载购物车…" />
    <ErrorState v-else-if="error" :text="error" @retry="load" />
    <block v-else-if="items.length">
      <view class="cart-list">
        <view class="cart-item" v-for="it in items" :key="it.courseId">
          <view
            class="ci-check"
            :class="{ 'ci-check-on': it.valid && isSelected(it.courseId), 'ci-check-disabled': !it.valid }"
            @tap="toggleSelect(it)"
          >
            <text v-if="it.valid && isSelected(it.courseId)" class="ci-check-tick">✓</text>
          </view>
          <view class="ci-cover-wrap">
            <image v-if="it.coverUrl" class="ci-cover" :src="it.coverUrl" mode="aspectFill" />
            <view v-else class="ci-cover ci-cover-ph"></view>
          </view>
          <view class="ci-info">
            <text class="ci-name">{{ it.courseName }}</text>
            <text v-if="it.valid" class="ci-price">¥{{ yuan(it.price) }}</text>
            <text v-else class="ci-invalid">{{ invalidText(it.invalidReason) }}</text>
          </view>
          <text class="ci-remove" @tap="removeItem(it.courseId)">移除</text>
        </view>
      </view>

      <text class="cart-tip">课程为虚拟内容，支付后立即解锁；已购课程不支持退款。</text>
      <view class="bottom-space"></view>

      <view class="settle-bar">
        <view class="sb-all" @tap="toggleAll">
          <view class="ci-check" :class="{ 'ci-check-on': allSelected }"><text v-if="allSelected" class="ci-check-tick">✓</text></view>
          <text class="sb-all-text">全选</text>
        </view>
        <view class="sb-right">
          <view class="sb-sum">
            <view class="sb-total-line">
              <text class="sb-total-label">合计</text>
              <text class="sb-total">¥{{ yuan(selectedAmount) }}</text>
            </view>
            <text class="sb-count">已选 {{ selectedCount }} 门</text>
          </view>
          <view class="sb-btn" :class="{ 'sb-btn-disabled': selectedCount === 0 }" @tap="goCheckout">
            <text class="sb-btn-text">去结算({{ selectedCount }})</text>
          </view>
        </view>
      </view>
    </block>
    <block v-else>
      <EmptyState text="购物车还是空的" />
      <view class="empty-btn" @tap="goCourseList"><text class="empty-btn-text">去逛逛课程</text></view>
    </block>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import LoadingState from '@/components/LoadingState.vue'
import EmptyState from '@/components/EmptyState.vue'
import ErrorState from '@/components/ErrorState.vue'
import { getCartListApi, removeCartApi, yuan, type CartItem } from '@/api/cart'
import { useTheme } from '@/composables/useTheme'

const { themeClass } = useTheme()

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

const loading = ref<boolean>(true)
const error = ref<string>('')
const items = ref<CartItem[]>([])
const selected = ref<Set<number>>(new Set())
/** 是否已完成首次加载（首次默认全选，之后保留用户勾选） */
const initialized = ref<boolean>(false)

const validItems = computed<CartItem[]>(() => items.value.filter((i) => i.valid))
const isSelected = (id: number): boolean => selected.value.has(id)
const selectedCount = computed<number>(() => validItems.value.filter((i) => selected.value.has(i.courseId)).length)
const selectedAmount = computed<number>(() =>
  items.value.filter((i) => i.valid && selected.value.has(i.courseId)).reduce((s, i) => s + (Number(i.price) || 0), 0)
)
const allSelected = computed<boolean>(() => validItems.value.length > 0 && validItems.value.every((i) => selected.value.has(i.courseId)))

function toggleSelect(it: CartItem) {
  if (!it.valid) return
  const s = new Set(selected.value)
  if (s.has(it.courseId)) s.delete(it.courseId)
  else s.add(it.courseId)
  selected.value = s
}
function toggleAll() {
  const s = new Set(selected.value)
  if (allSelected.value) validItems.value.forEach((i) => s.delete(i.courseId))
  else validItems.value.forEach((i) => s.add(i.courseId))
  selected.value = s
}

function invalidText(r: string | null): string {
  switch (r) {
    case 'NOT_FOUND': return '课程已删除'
    case 'DELISTED': return '已下架'
    case 'NOT_APPROVED': return '未通过审核'
    case 'OWNED_BY_SELF': return '本人课程不可购买'
    case 'ALREADY_ENROLLED': return '已拥有该课程'
    default: return '不可购买'
  }
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const d = await getCartListApi()
    const prev = new Set(selected.value)
    items.value = d.items
    if (!initialized.value) {
      // 首次进入默认全选；再次返回购物车时保留用户此前的勾选，避免从确认页返回后被重置
      const s = new Set<number>()
      d.items.forEach((i) => { if (i.valid) s.add(i.courseId) })
      selected.value = s
      initialized.value = true
    } else {
      const s = new Set<number>()
      d.items.forEach((i) => { if (i.valid && prev.has(i.courseId)) s.add(i.courseId) })
      selected.value = s
    }
  } catch (e: any) {
    error.value = (e && (e.msg || e.message)) || '购物车加载失败，请重试'
  }
  finally { loading.value = false }
}

async function removeItem(id: number) {
  try {
    await removeCartApi(id)
    uni.showToast({ title: '已移除', icon: 'none' })
    await load()
  } catch (e) { /* ignore */ }
}

function goCheckout() {
  if (selectedCount.value === 0) { uni.showToast({ title: '请选择课程', icon: 'none' }); return }
  const ids = validItems.value.filter((i) => selected.value.has(i.courseId)).map((i) => i.courseId)
  uni.navigateTo({ url: '/pages-sub/course/order-confirm?courseIds=' + ids.join(',') })
}
function goCourseList() { uni.reLaunch({ url: '/pages/index/index' }) }
function goBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/index/index' })
}

onShow(() => { load() })
</script>

<style lang="scss" scoped>
.cart-page { min-height: 100vh; box-sizing: border-box; padding-bottom: calc(140rpx + env(safe-area-inset-bottom)); @include eduPageGradientStrong; }
.nav-bar { position: fixed; top: 0; left: 0; right: 0; z-index: 99; background: transparent; }
.nav-bar-inner { display: flex; align-items: center; padding-left: 16rpx; }
.nav-back { width: 72rpx; height: 72rpx; display: flex; align-items: center; justify-content: center; }
.back-icon { font-size: 44rpx; color: $edu-text-primary; }
.nav-title { flex: 1; font-size: 40rpx; font-weight: 700; color: $edu-text-primary; margin-left: 8rpx; }
.nav-right { width: 72rpx; }

.cart-list { margin: 24rpx 24rpx 0; }
.cart-item { display: flex; align-items: center; padding: 28rpx 24rpx; margin-bottom: 20rpx; border-radius: 24rpx; background-color: $edu-surface; box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.04); }
.ci-check { width: 44rpx; height: 44rpx; border-radius: 50%; border: 3rpx solid $edu-outline; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.ci-check-on { background: $edu-primary; border-color: $edu-primary; }
.ci-check-disabled { opacity: 0.4; }
.ci-check-tick { font-size: 28rpx; color: #FFFFFF; }
.ci-cover-wrap { width: 120rpx; height: 120rpx; border-radius: 16rpx; overflow: hidden; margin: 0 24rpx; flex-shrink: 0; }
.ci-cover { width: 100%; height: 100%; }
.ci-cover-ph { background: linear-gradient(135deg, #DCE8FF 0%, #3677EF 100%); }
.ci-info { flex: 1; min-width: 0; }
.ci-name { display: block; font-size: 32rpx; font-weight: 700; color: $edu-text-primary; line-height: 1.4; }
.ci-price { display: block; font-size: 32rpx; font-weight: 800; color: $edu-accent-coral; margin-top: 16rpx; }
.ci-invalid { display: block; font-size: 26rpx; color: $edu-text-hint; margin-top: 16rpx; }
.ci-remove { font-size: 28rpx; color: $edu-text-secondary; padding: 8rpx 8rpx 8rpx 24rpx; flex-shrink: 0; }

.cart-tip { display: block; font-size: 24rpx; color: $edu-text-hint; margin: 8rpx 40rpx 0; line-height: 1.6; }
.bottom-space { height: 40rpx; }

.settle-bar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 50; display: flex; align-items: center; justify-content: space-between; padding: 18rpx 32rpx calc(18rpx + env(safe-area-inset-bottom)); background-color: $edu-surface; box-shadow: 0 -2rpx 16rpx rgba(0, 0, 0, 0.06); }
.sb-all { display: flex; align-items: center; }
.sb-all-text { font-size: 28rpx; color: $edu-text-secondary; margin-left: 16rpx; }
.sb-right { display: flex; align-items: center; }
.sb-sum { display: flex; flex-direction: column; align-items: flex-end; margin-right: 24rpx; }
.sb-total-line { display: flex; align-items: baseline; }
.sb-total-label { font-size: 26rpx; color: $edu-text-secondary; margin-right: 8rpx; }
.sb-total { font-size: 38rpx; font-weight: 800; color: $edu-accent-coral; }
.sb-count { font-size: 22rpx; color: $edu-text-hint; margin-top: 4rpx; }
.sb-btn { height: 80rpx; padding: 0 44rpx; border-radius: 40rpx; display: flex; align-items: center; justify-content: center; @include eduBrandGradient; }
.sb-btn-disabled { background: $edu-outline; }
.sb-btn-text { font-size: 30rpx; font-weight: 700; color: #FFFFFF; }

.empty-btn { display: flex; align-items: center; justify-content: center; margin: 24rpx auto 0; width: 320rpx; height: 88rpx; border-radius: 44rpx; @include eduBrandGradient; }
.empty-btn-text { font-size: 30rpx; font-weight: 600; color: #FFFFFF; }
</style>