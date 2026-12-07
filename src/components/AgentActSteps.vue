<template>
  <view class="act-card">
    <view class="act-head">
      <text class="act-badge">⚡ 执行任务</text>
      <text class="act-status" :class="'st-' + statusKey">{{ statusText }}</text>
      <view class="act-stop" v-if="data.running" @tap="emit('cancel')">
        <text class="act-stop-icon">◼</text><text class="act-stop-text">停止</text>
      </view>
    </view>

    <view class="act-progress"><view class="act-progress-bar" :style="{ width: pct + '%' }"></view></view>
    <text class="act-current" v-if="data.running && data.currentStep">{{ data.currentStep }}…</text>

    <view class="act-steps" v-if="data.steps && data.steps.length">
      <view class="act-step" v-for="s in data.steps" :key="s.seq">
        <view class="act-dot" :class="'dot-' + s.tone"></view>
        <view class="act-step-main">
          <text class="act-step-title">{{ s.icon }} {{ s.title }}</text>
          <text class="act-step-sub" v-if="s.sub">{{ s.sub }}</text>
        </view>
      </view>
    </view>

    <view class="act-answer" v-if="data.answer">
      <text class="act-answer-text">{{ data.answer }}</text>
    </view>

    <text class="act-warn" v-if="data.status === 'SUCCESS' && data.truncated">已到达执行上限，结果可能不完整</text>
    <text class="act-warn" v-else-if="data.degradeReason">{{ data.degradeReason }}</text>
    <text class="act-err" v-if="data.errorMsg">执行失败：{{ data.errorMsg }}</text>

    <view class="act-refs" v-if="data.refs && data.refs.length">
      <text class="act-refs-label">来源</text>
      <text class="act-ref-chip" v-for="(r, i) in data.refs" :key="i">{{ actRefText(r) }}</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { AgentActPayload } from '@/types/agent'
import { actRefText } from '@/types/agent'

const props = defineProps<{ data: AgentActPayload }>()
const emit = defineEmits(['cancel'])

const statusKey = computed<string>(() => {
  const s = props.data.status
  if (s === 'SUCCESS') return 'done'
  if (s === 'FAILED') return 'failed'
  if (s === 'CANCELED') return 'canceled'
  if (s === 'RUNNING') return 'running'
  return 'waiting'
})
const statusText = computed<string>(() => {
  const map: Record<string, string> = { done: '已完成', failed: '执行失败', canceled: '已取消', running: '进行中', waiting: '排队中' }
  return map[statusKey.value] || props.data.status
})
const pct = computed<number>(() => {
  if (statusKey.value === 'done') return 100
  return Math.max(5, Math.min(100, props.data.progress || 0))
})
</script>

<style lang="scss" scoped>
.act-card { max-width: 92%; padding: 28rpx; border-radius: 8rpx 28rpx 28rpx 28rpx; background-color: $edu-surface; box-shadow: 0 6rpx 18rpx rgba(0, 0, 0, 0.04); }
.act-head { display: flex; align-items: center; }
.act-badge { font-size: 28rpx; font-weight: 700; color: $edu-primary; }
.act-status { font-size: 24rpx; padding: 4rpx 16rpx; border-radius: 16rpx; margin-left: 16rpx; }
.st-waiting { color: $edu-text-hint; background-color: $edu-surface-variant; }
.st-running { color: $edu-primary; background-color: rgba(54, 119, 239, 0.12); }
.st-done { color: #1FA463; background-color: rgba(31, 164, 99, 0.12); }
.st-failed { color: #D04030; background-color: rgba(208, 64, 48, 0.12); }
.st-canceled { color: $edu-text-hint; background-color: $edu-surface-variant; }
.act-stop { margin-left: auto; display: inline-flex; align-items: center; padding: 8rpx 22rpx; border-radius: 28rpx; background-color: rgba(208, 64, 48, 0.10); }
.act-stop-icon { font-size: 22rpx; color: #D04030; margin-right: 8rpx; }
.act-stop-text { font-size: 24rpx; color: #D04030; }

.act-progress { height: 10rpx; border-radius: 5rpx; background-color: $edu-surface-variant; overflow: hidden; margin-top: 20rpx; }
.act-progress-bar { height: 100%; border-radius: 5rpx; @include eduBrandGradient; transition: width 0.4s ease; }
.act-current { display: block; font-size: 26rpx; color: $edu-text-hint; margin-top: 14rpx; }

.act-steps { margin-top: 20rpx; }
.act-step { display: flex; align-items: flex-start; padding: 10rpx 0; }
.act-dot { width: 16rpx; height: 16rpx; border-radius: 50%; margin: 12rpx 16rpx 0 0; flex-shrink: 0; background-color: $edu-text-hint; }
.dot-tool { background-color: $edu-primary; }
.dot-done { background-color: #1FA463; }
.dot-error { background-color: #D04030; }
.act-step-main { flex: 1; min-width: 0; }
.act-step-title { display: block; font-size: 28rpx; color: $edu-text-primary; }
.act-step-sub { display: block; font-size: 24rpx; color: $edu-text-hint; margin-top: 4rpx; word-break: break-all; }

.act-answer { margin-top: 20rpx; padding-top: 20rpx; border-top: 2rpx solid $edu-divider; }
.act-answer-text { font-size: 30rpx; color: $edu-text-primary; line-height: 1.7; white-space: pre-wrap; }
.act-warn { display: block; font-size: 24rpx; color: #C77700; margin-top: 16rpx; }
.act-err { display: block; font-size: 24rpx; color: #D04030; margin-top: 16rpx; }
.act-refs { display: flex; flex-wrap: wrap; align-items: center; margin-top: 18rpx; }
.act-refs-label { font-size: 24rpx; color: $edu-text-hint; margin-right: 12rpx; }
.act-ref-chip { font-size: 22rpx; color: $edu-primary; background-color: rgba(54, 119, 239, 0.10); padding: 6rpx 16rpx; border-radius: 16rpx; margin-right: 12rpx; margin-bottom: 8rpx; }
</style>