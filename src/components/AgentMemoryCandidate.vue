<template>
  <view class="memc" v-if="list.length">
    <view class="memc-head">
      <text class="memc-icon">🧠</text>
      <text class="memc-title">要阿星记住这些吗？</text>
      <text class="memc-sub">确认后跨会话生效，可在「记忆管理」查看</text>
    </view>
    <view class="memc-item" v-for="c in list" :key="c.candidateId">
      <text class="memc-content">{{ c.content }}</text>
      <text class="memc-reason" v-if="c.reason">{{ c.reason }}</text>
      <view class="memc-actions">
        <block v-if="stateOf(c.candidateId) === 'pending'">
          <view class="memc-btn memc-save" @tap="save(c)"><text class="memc-save-text">保存</text></view>
          <view class="memc-btn" @tap="ignore(c)"><text class="memc-ignore-text">忽略</text></view>
        </block>
        <text v-else-if="stateOf(c.candidateId) === 'saving'" class="memc-done">保存中…</text>
        <text v-else-if="stateOf(c.candidateId) === 'saved'" class="memc-done memc-done-ok">✓ 已记住</text>
        <text v-else class="memc-done memc-done-mute">已忽略</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { reactive, computed } from 'vue'
import { addMemoryApi } from '@/api/agent'
import { errorMessage } from '@/utils/error'

interface Cand { candidateId: string; content: string; reason?: string }
const props = defineProps<{ candidates: Cand[] }>()

const list = computed<Cand[]>(() => (props.candidates || []).slice(0, 3))
const states = reactive<Record<string, string>>({})

function stateOf(id: string): string { return states[id] || 'pending' }
async function save(c: Cand) {
  if (states[c.candidateId]) return
  states[c.candidateId] = 'saving'
  try {
    await addMemoryApi(c.content, 'app')
    states[c.candidateId] = 'saved'
    uni.showToast({ title: '已记住', icon: 'none' })
  } catch (e) {
    states[c.candidateId] = 'pending'
    uni.showToast({ title: errorMessage(e, '保存失败'), icon: 'none' })
  }
}
function ignore(c: Cand) { states[c.candidateId] = 'ignored' }
</script>

<style lang="scss" scoped>
.memc { max-width: 92%; margin-top: 16rpx; padding: 24rpx 26rpx; border-radius: 20rpx; background-color: rgba(54, 119, 239, 0.08); border: 2rpx solid rgba(54, 119, 239, 0.18); }
.memc-head { display: flex; flex-direction: column; }
.memc-icon { font-size: 28rpx; }
.memc-title { font-size: 28rpx; font-weight: 700; color: $edu-primary; margin-top: 4rpx; }
.memc-sub { font-size: 22rpx; color: $edu-text-hint; margin-top: 6rpx; }
.memc-item { margin-top: 20rpx; padding-top: 20rpx; border-top: 2rpx solid rgba(54, 119, 239, 0.14); }
.memc-content { display: block; font-size: 28rpx; color: $edu-text-primary; line-height: 1.5; }
.memc-reason { display: block; font-size: 22rpx; color: $edu-text-hint; margin-top: 6rpx; }
.memc-actions { display: flex; align-items: center; margin-top: 16rpx; }
.memc-btn { height: 60rpx; padding: 0 28rpx; border-radius: 30rpx; display: flex; align-items: center; justify-content: center; margin-right: 20rpx; background-color: $edu-surface; }
.memc-save { @include eduBrandGradient; }
.memc-save-text { font-size: 26rpx; color: #FFFFFF; font-weight: 600; }
.memc-ignore-text { font-size: 26rpx; color: $edu-text-secondary; }
.memc-done { font-size: 26rpx; }
.memc-done-ok { color: #1FA463; }
.memc-done-mute { color: $edu-text-hint; }
</style>