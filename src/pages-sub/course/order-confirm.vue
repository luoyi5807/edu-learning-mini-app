<template>
  <view class="oc-page" :class="themeClass">
    <view class="nav-bar" :style="{ paddingTop: statusBarHeight + 'px' }">
      <view class="nav-bar-inner" :style="{ height: navContentHeight + 'px' }">
        <view class="nav-back" @tap="goBack"><text class="back-icon">←</text></view>
        <text class="nav-title">确认订单</text>
      </view>
    </view>
    <view class="nav-placeholder" :style="{ height: (statusBarHeight + navContentHeight) + 'px' }"></view>

    <LoadingState v-if="loading" text="正在确认订单…" />
    <block v-else-if="data">
      <view class="pending-warn" v-if="data.hasPendingOrder">
        存在 {{ data.pendingOrderCount }} 笔待支付订单，请先前往「我的订单」支付或取消后再结算。
        <text class="pending-link" @tap="goOrders">去处理 ›</text>
      </view>

      <view class="goods-card">
        <text class="card-title">课程（{{ data.count }}）</text>
        <view class="gc-item" v-for="it in data.items" :key="it.courseId">
          <view class="gc-cover-wrap">
            <image v-if="it.coverUrl" class="gc-cover" :src="it.coverUrl" mode="aspectFill" />
            <view v-else class="gc-cover gc-cover-ph"></view>
          </view>
          <view class="gc-info">
            <text class="gc-name">{{ it.courseName }}</text>
            <text class="gc-author" v-if="it.authorName">{{ it.authorName }}</text>
          </view>
          <text class="gc-price">¥{{ yuan(it.price) }}</text>
        </view>
      </view>

      <view class="sum-card">
        <view class="sum-row"><text class="sum-k">商品合计</text><text class="sum-v">¥{{ yuan(data.totalAmount) }}</text></view>
        <view class="sum-row"><text class="sum-k">优惠</text><text class="sum-v">-¥{{ yuan(data.discountAmount) }}</text></view>
        <view class="sum-row sum-row-total"><text class="sum-k">实付款</text><text class="sum-pay">¥{{ yuan(data.payAmount) }}</text></view>
      </view>

      <view class="pay-card">
        <text class="card-title">支付方式</text>
        <view class="pay-method" v-for="m in data.paymentMethods" :key="m.code">
          <view class="pm-left">
            <text class="pm-name">{{ m.name }}</text>
            <text class="pm-desc">{{ m.description }}</text>
          </view>
          <text class="pm-radio">●</text>
        </view>
      </view>

      <view class="agree-row" @tap="agreed = !agreed">
        <view class="agree-box" :class="{ 'agree-box-on': agreed }">
          <text v-if="agreed" class="agree-tick">✓</text>
        </view>
        <text class="agree-text">我已阅读并同意</text>
        <text class="agree-link" @tap.stop="openAgreement">《平台服务协议》</text>
      </view>

      <view class="bottom-space"></view>

      <view class="settle-bar">
        <view class="sb-sum">
          <text class="sb-total-label">合计</text>
          <text class="sb-total">¥{{ yuan(data.payAmount) }}</text>
        </view>
        <view class="sb-btn" :class="{ 'sb-btn-disabled': data.hasPendingOrder || submitting || !agreed }" @tap="pay">
          <text class="sb-btn-text">{{ submitting ? '支付中…' : '立即支付' }}</text>
        </view>
      </view>
    </block>
    <EmptyState v-else :text="errorText" />
    <view v-if="!loading && !data" class="retry-btn" @tap="load"><text class="retry-text">重新加载</text></view>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import LoadingState from '@/components/LoadingState.vue'
import EmptyState from '@/components/EmptyState.vue'
import { confirmCartApi, checkoutCartApi, mockPayBatchApi, removeCartApi, yuan, type ConfirmData } from '@/api/cart'
import { useTheme } from '@/composables/useTheme'

const { themeClass } = useTheme()

const statusBarHeight = ref<number>(0)
const navContentHeight = ref<number>(44)
const sysInfo = uni.getSystemInfoSync()
statusBarHeight.value = sysInfo.statusBarHeight || 0
// #ifdef MP-WEIXIN
const menuButton = uni.getMenuButtonBoundingClientRect()
if (menuButton) navContentHeight.value = (menuButton.top - statusBarHeight.value) * 2 + menuButton.height
// #endif

const ids = ref<number[]>([])
const data = ref<ConfirmData | null>(null)
const loading = ref<boolean>(true)
const submitting = ref<boolean>(false)
const agreed = ref<boolean>(false)
const errorText = ref<string>('订单信息加载失败')
/** 同一页面内复用幂等键：弱网/超时后重试不会被后端当成两笔新下单 */
const checkoutKey = 'checkout-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)
const payKey = 'pay-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)

function openAgreement() {
  uni.navigateTo({ url: '/pages-sub/mine/agreement?type=user_agreement' })
}
function goOrders() {
  uni.navigateTo({ url: '/pages-sub/mine/my-orders' })
}

async function load() {
  loading.value = true
  errorText.value = '订单信息加载失败'
  try {
    data.value = await confirmCartApi(ids.value)
  } catch (e: any) {
    // 业务失败（已拥有/下架/免费课）与网络失败都要给出可读原因，便于重试
    errorText.value = (e && (e.msg || e.message)) || '订单信息加载失败，请重试'
  }
  finally { loading.value = false }
}

async function pay() {
  if (!data.value || submitting.value) return
  if (!agreed.value) { uni.showToast({ title: '请先阅读并同意平台服务协议', icon: 'none' }); return }
  if (data.value.hasPendingOrder) { uni.showToast({ title: '请先处理待支付订单', icon: 'none' }); return }
  submitting.value = true
  try {
    const res = await checkoutCartApi(ids.value, checkoutKey)
    const batchNo = res && res.payBatchNo
    if (data.value.mockPayEnabled && batchNo) {
      await mockPayBatchApi(batchNo, payKey)
      uni.showToast({ title: '支付成功', icon: 'success', duration: 1000 })
    } else {
      uni.showToast({ title: '下单成功，请等待确认收款', icon: 'none', duration: 1200 })
    }
    // 支付成功后把已购课程移出购物车（后端结算不自动清车）
    ids.value.forEach((id) => removeCartApi(id).catch(() => {}))
    uni.$emit('cart:changed')
    setTimeout(() => { uni.redirectTo({ url: '/pages-sub/mine/my-orders' }) }, 1000)
  } catch (e) {
    // 结算/支付失败（如并发待支付拦截）request 已 toast；若已生成订单则刷新确认页
    load()
  } finally {
    submitting.value = false
  }
}

function goBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages-sub/course/cart' })
}

onLoad((q) => {
  const raw = (q && q.courseIds) ? String(q.courseIds) : ''
  ids.value = raw.split(',').map((s) => Number(s)).filter((n) => n > 0)
  load()
})
</script>

<style lang="scss" scoped>
.oc-page { min-height: 100vh; box-sizing: border-box; padding: 0 32rpx calc(140rpx + env(safe-area-inset-bottom)); @include eduPageGradientStrong; }
.nav-bar { position: fixed; top: 0; left: 0; right: 0; z-index: 99; background: transparent; }
.nav-bar-inner { display: flex; align-items: center; padding-left: 16rpx; }
.nav-back { width: 72rpx; height: 72rpx; display: flex; align-items: center; justify-content: center; }
.back-icon { font-size: 44rpx; color: $edu-text-primary; }
.nav-title { font-size: 40rpx; font-weight: 700; color: $edu-text-primary; margin-left: 8rpx; }

.pending-warn { margin-top: 24rpx; padding: 24rpx 28rpx; border-radius: 20rpx; background-color: #FDEEDC; color: #B25A00; font-size: 26rpx; line-height: 1.5; }

.card-title { display: block; font-size: 32rpx; font-weight: 700; color: $edu-text-primary; margin-bottom: 8rpx; }
.goods-card { margin-top: 24rpx; padding: 32rpx; border-radius: 24rpx; background-color: $edu-surface; box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.04); }
.gc-item { display: flex; align-items: center; padding: 24rpx 0; border-bottom: 2rpx solid $edu-divider; }
.gc-item:last-child { border-bottom: none; }
.gc-cover-wrap { width: 110rpx; height: 110rpx; border-radius: 16rpx; overflow: hidden; flex-shrink: 0; }
.gc-cover { width: 100%; height: 100%; }
.gc-cover-ph { background: linear-gradient(135deg, #DCE8FF 0%, #3677EF 100%); }
.gc-info { flex: 1; min-width: 0; margin: 0 24rpx; }
.gc-name { display: block; font-size: 30rpx; font-weight: 700; color: $edu-text-primary; line-height: 1.4; }
.gc-author { display: block; font-size: 24rpx; color: $edu-text-secondary; margin-top: 10rpx; }
.gc-price { font-size: 32rpx; font-weight: 800; color: $edu-accent-coral; flex-shrink: 0; }

.sum-card { margin-top: 28rpx; padding: 24rpx 32rpx; border-radius: 24rpx; background-color: $edu-surface; box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.04); }
.sum-row { display: flex; align-items: center; justify-content: space-between; padding: 16rpx 0; }
.sum-k { font-size: 28rpx; color: $edu-text-secondary; }
.sum-v { font-size: 28rpx; color: $edu-text-primary; }
.sum-row-total { border-top: 2rpx solid $edu-divider; margin-top: 8rpx; padding-top: 24rpx; }
.sum-pay { font-size: 38rpx; font-weight: 800; color: $edu-accent-coral; }

.pay-card { margin-top: 28rpx; padding: 32rpx; border-radius: 24rpx; background-color: $edu-surface; box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.04); }
.pay-method { display: flex; align-items: center; justify-content: space-between; padding: 24rpx 0; }
.pm-left { display: flex; flex-direction: column; }
.pm-name { font-size: 30rpx; font-weight: 600; color: $edu-text-primary; }
.pm-desc { font-size: 24rpx; color: $edu-text-hint; margin-top: 8rpx; }
.pm-radio { font-size: 34rpx; color: $edu-primary; }

.agree-row { display: flex; align-items: center; justify-content: center; margin-top: 32rpx; padding: 0 8rpx; }
.agree-box { width: 32rpx; height: 32rpx; border-radius: 8rpx; border: 2rpx solid $edu-outline; margin-right: 12rpx; display: flex; align-items: center; justify-content: center; box-sizing: border-box; }
.agree-box-on { background-color: $edu-primary; border-color: $edu-primary; }
.agree-tick { font-size: 22rpx; color: #FFFFFF; line-height: 1; }
.agree-text { font-size: 24rpx; color: $edu-text-secondary; }
.agree-link { font-size: 24rpx; color: $edu-primary; }
.pending-link { font-size: 26rpx; color: $edu-primary; font-weight: 700; margin-left: 8rpx; }
.retry-btn { margin: 40rpx auto 0; width: 240rpx; height: 76rpx; border-radius: 38rpx; display: flex; align-items: center; justify-content: center; @include eduBrandGradient; }
.retry-text { font-size: 28rpx; color: #FFFFFF; font-weight: 700; }

.bottom-space { height: 40rpx; }
.settle-bar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 50; display: flex; align-items: center; justify-content: space-between; padding: 18rpx 32rpx calc(18rpx + env(safe-area-inset-bottom)); background-color: $edu-surface; box-shadow: 0 -2rpx 16rpx rgba(0, 0, 0, 0.06); }
.sb-sum { display: flex; align-items: baseline; }
.sb-total-label { font-size: 26rpx; color: $edu-text-secondary; margin-right: 8rpx; }
.sb-total { font-size: 40rpx; font-weight: 800; color: $edu-accent-coral; }
.sb-btn { height: 84rpx; padding: 0 64rpx; border-radius: 42rpx; display: flex; align-items: center; justify-content: center; @include eduBrandGradient; }
.sb-btn-disabled { background: $edu-outline; }
.sb-btn-text { font-size: 32rpx; font-weight: 700; color: #FFFFFF; }
</style>