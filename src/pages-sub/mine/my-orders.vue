<template>
  <view class="orders-page" :class="themeClass">
    <view class="nav-bar" :style="{ paddingTop: statusBarHeight + 'px' }">
      <view class="nav-bar-inner" :style="{ height: navContentHeight + 'px', paddingRight: capsuleGap + 'px' }">
        <view class="nav-back" @tap="goBack"><text class="back-icon">←</text></view>
        <text class="nav-title">我的订单</text>
        <view class="nav-right"></view>
      </view>
    </view>

    <view class="tabs" :style="{ marginTop: (statusBarHeight + navContentHeight) + 'px' }">
      <view class="tab-item" :class="{ 'tab-item-active': tab === 'course' }" @tap="tab = 'course'">
        <text class="tab-text">课程</text>
        <view class="tab-underline" v-if="tab === 'course'"></view>
      </view>
      <view class="tab-item" :class="{ 'tab-item-active': tab === 'points' }" @tap="tab = 'points'">
        <text class="tab-text">积分兑换</text>
        <view class="tab-underline" v-if="tab === 'points'"></view>
      </view>
    </view>

    <scroll-view class="list-scroll" scroll-y :style="{ top: headerTotalPx + 'px' }">
      <!-- 课程订单 -->
      <block v-if="tab === 'course'">
        <text class="list-count" v-if="courseOrders.length">共 {{ courseOrders.length }} 笔课程订单</text>
        <EmptyState v-if="!loading && courseOrders.length === 0" text="还没有课程订单" />
        <view class="order-card" v-for="o in courseOrders" :key="o.orderId">
          <view class="oc-head">
            <image v-if="o.coverUrl" class="oc-cover" :src="o.coverUrl" mode="aspectFill" />
            <view v-else class="oc-cover oc-cover-ph"></view>
            <view class="oc-title-wrap">
              <text class="oc-title">{{ o.productName }}</text>
              <text class="oc-seller" v-if="o.sellerName">{{ o.sellerName }}</text>
            </view>
            <text class="oc-status">{{ orderStatusText(o.orderStatus) }}</text>
          </view>
          <view class="oc-amount">
            <text class="oc-amount-label">实付款</text>
            <text class="oc-amount-val">¥{{ o.payAmount.toFixed(2) }}</text>
          </view>
          <view class="oc-meta">
            <view class="oc-meta-row"><text class="oc-meta-k">订单号</text><text class="oc-meta-v">{{ o.orderNo }}</text></view>
            <view class="oc-meta-row"><text class="oc-meta-k">下单时间</text><text class="oc-meta-v">{{ o.createTime }}</text></view>
            <view class="oc-meta-row"><text class="oc-meta-k">支付方式</text><text class="oc-meta-v">{{ payMethodText(o.paymentMethod) }}</text></view>
          </view>
        </view>
      </block>

      <!-- 积分兑换 -->
      <block v-else>
        <view class="ex-summary">
          <text class="ex-count">共 {{ exRecords.length }} 笔兑换</text>
          <text class="ex-total">累计消耗 <text class="ex-total-num">{{ pointsConsumed }}</text> 积分</text>
        </view>
        <EmptyState v-if="!loading && exRecords.length === 0" text="还没有兑换记录" />
        <view class="ex-card" v-for="e in exRecords" :key="e.orderId">
          <image v-if="e.coverUrl" class="ex-cover" :src="e.coverUrl" mode="aspectFill" />
          <view v-else class="ex-cover ex-cover-ph"></view>
          <view class="ex-body">
            <view class="ex-row1">
              <text class="ex-name">{{ e.productName }}</text>
              <text class="ex-cost">-{{ e.pointsCost }}</text>
            </view>
            <text class="ex-time">{{ e.createTime }}</text>
            <view class="ex-row3">
              <text class="ex-code">兑换码 {{ e.redemptionCode }}</text>
              <text class="ex-done">已兑换</text>
            </view>
          </view>
        </view>
      </block>

      <view class="bottom-space"></view>
    </scroll-view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import EmptyState from '@/components/EmptyState.vue'
import { getCourseOrdersApi, orderStatusText, payMethodText, type CourseOrder } from '@/api/order'
import { getExchangeRecordsApi, totalConsumed, type ExchangeRecord } from '@/api/mall'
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

const tab = ref<'course' | 'points'>('course')
const loading = ref<boolean>(false)
const courseOrders = ref<CourseOrder[]>([])
const exRecords = ref<ExchangeRecord[]>([])
const pointsConsumed = computed<number>(() => totalConsumed(exRecords.value))

/** 头部总高 = 状态栏 + 导航栏(px) + tabs 行(约 88rpx 转 px)，滚动区从此处起，避免与 tab 文字重叠 */
const headerTotalPx = computed<number>(() => {
  const rpxToPx = sysInfo.windowWidth / 750
  return statusBarHeight.value + navContentHeight.value + Math.round(88 * rpxToPx)
})

async function loadAll() {
  loading.value = true
  try {
    const [co, ex] = await Promise.all([
      getCourseOrdersApi(1, 50),
      getExchangeRecordsApi(1, 50)
    ])
    courseOrders.value = co.list
    exRecords.value = ex.list
  } catch (e) { /* 单个失败不影响另一 Tab */ }
  finally { loading.value = false }
}

onShow(() => { loadAll() })

function goBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/index/index' })
}
</script>

<style lang="scss" scoped>
.orders-page { min-height: 100vh; background-color: $edu-bg; }
.nav-bar { position: fixed; top: 0; left: 0; right: 0; z-index: 99; background: var(--edu-surface); box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.06); }
.nav-bar-inner { display: flex; align-items: center; padding-left: 16rpx; }
.nav-back { width: 72rpx; height: 72rpx; display: flex; align-items: center; justify-content: center; }
.back-icon { font-size: 44rpx; color: $edu-text-primary; }
.nav-title { flex: 1; font-size: 40rpx; font-weight: 700; color: $edu-text-primary; margin-left: 8rpx; }
.nav-right { width: 72rpx; }

.tabs { display: flex; align-items: center; background-color: var(--edu-surface); border-bottom: 2rpx solid $edu-divider; }
.tab-item { position: relative; flex: 1; display: flex; flex-direction: column; align-items: center; padding: 24rpx 0 20rpx; }
.tab-text { font-size: 30rpx; color: $edu-text-secondary; }
.tab-item-active .tab-text { font-size: 32rpx; font-weight: 700; color: $edu-primary; }
.tab-underline { position: absolute; bottom: 0; width: 56rpx; height: 6rpx; border-radius: 3rpx; background: $edu-primary; }

.list-scroll { position: absolute; left: 0; right: 0; bottom: 0; box-sizing: border-box; }
.list-count { display: block; font-size: 28rpx; color: $edu-text-secondary; margin: 16rpx 32rpx; }

.order-card { margin: 16rpx 24rpx; padding: 28rpx; border-radius: 28rpx; background-color: $edu-surface; box-shadow: 0 6rpx 24rpx rgba(0, 0, 0, 0.05); }
.oc-head { display: flex; align-items: flex-start; }
.oc-cover { width: 120rpx; height: 160rpx; border-radius: 16rpx; flex-shrink: 0; }
.oc-cover-ph { background: linear-gradient(135deg, #DCE8FF 0%, #3677EF 100%); }
.oc-title-wrap { flex: 1; margin: 0 20rpx; }
.oc-title { display: block; font-size: 32rpx; font-weight: 700; color: $edu-text-primary; line-height: 1.4; }
.oc-seller { display: block; font-size: 24rpx; color: $edu-text-secondary; margin-top: 12rpx; }
.oc-status { font-size: 26rpx; font-weight: 600; color: $edu-primary; flex-shrink: 0; }
.oc-amount { display: flex; align-items: center; justify-content: space-between; margin-top: 24rpx; padding-top: 20rpx; border-top: 2rpx solid $edu-divider; }
.oc-amount-label { font-size: 30rpx; font-weight: 700; color: $edu-text-primary; }
.oc-amount-val { font-size: 34rpx; font-weight: 800; color: $edu-text-primary; }
.oc-meta { margin-top: 16rpx; }
.oc-meta-row { display: flex; align-items: center; justify-content: space-between; margin-top: 10rpx; }
.oc-meta-k { font-size: 26rpx; color: $edu-text-hint; }
.oc-meta-v { font-size: 26rpx; color: $edu-text-secondary; }

.ex-summary { display: flex; align-items: center; justify-content: space-between; margin: 16rpx 32rpx; }
.ex-count { font-size: 28rpx; color: $edu-text-secondary; }
.ex-total { font-size: 28rpx; color: $edu-text-secondary; }
.ex-total-num { font-weight: 700; color: $edu-primary; }
.ex-card { display: flex; align-items: flex-start; margin: 16rpx 24rpx; padding: 28rpx; border-radius: 28rpx; background-color: $edu-surface; box-shadow: 0 6rpx 24rpx rgba(0, 0, 0, 0.05); }
.ex-cover { width: 120rpx; height: 120rpx; border-radius: 16rpx; flex-shrink: 0; }
.ex-cover-ph { background: linear-gradient(135deg, #DCE8FF 0%, #3677EF 100%); }
.ex-body { flex: 1; margin-left: 20rpx; }
.ex-row1 { display: flex; align-items: center; justify-content: space-between; }
.ex-name { font-size: 32rpx; font-weight: 700; color: $edu-text-primary; }
.ex-cost { font-size: 30rpx; font-weight: 800; color: $edu-accent-coral; }
.ex-time { display: block; font-size: 24rpx; color: $edu-text-hint; margin-top: 10rpx; }
.ex-row3 { display: flex; align-items: center; justify-content: space-between; margin-top: 16rpx; }
.ex-code { font-size: 24rpx; color: $edu-text-secondary; }
.ex-done { font-size: 24rpx; color: $edu-accent-teal; background-color: rgba(0, 176, 192, 0.12); padding: 6rpx 18rpx; border-radius: 10rpx; }

.bottom-space { height: calc(60rpx + env(safe-area-inset-bottom)); }
</style>