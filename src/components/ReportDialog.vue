<template>
  <view class="report-root" v-if="visible" :class="themeClass">
    <view class="report-mask" @tap="close"></view>
    <view class="report-panel">
      <view class="rp-handle"></view>
      <view class="rp-header">
        <text class="rp-title">举报{{ targetTypeName }}</text>
        <text class="rp-close" @tap="close">×</text>
      </view>

      <text class="rp-label">举报原因（必选）</text>
      <LoadingState v-if="loadingReasons" inline text="加载原因…" />
      <view class="rp-reasons" v-else>
        <text
            v-for="r in reasons" :key="r.code"
            class="rp-chip" :class="{ 'rp-chip-on': picked === r.code }"
            @tap="picked = r.code">{{ r.label }}</text>
      </view>

      <text class="rp-label">补充说明（选填，最多 200 字）</text>
      <textarea class="rp-textarea" v-model="detail" :maxlength="200" placeholder="请描述具体问题，有助于我们更快处理…" placeholder-class="rp-ph" auto-height />

      <view class="rp-submit" :class="{ 'rp-submit-disabled': !picked || submitting }" @tap="submit">
        <text class="rp-submit-text">{{ submitting ? '提交中…' : '提交举报' }}</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import LoadingState from '@/components/LoadingState.vue'
import { getReportReasonsApi, reportPostApi, reportCommentApi, type ReportReason } from '@/api/report'
import { useTheme } from '@/composables/useTheme'

const props = defineProps<{
  visible: boolean
  targetType: 'post' | 'comment'
  targetId: number
}>()
const emit = defineEmits(['close', 'done'])

const { themeClass } = useTheme()
const targetTypeName = computed(() => (props.targetType === 'post' ? '内容' : '评论'))

const reasons = ref<ReportReason[]>([])
const loadingReasons = ref<boolean>(false)
const picked = ref<string>('')
const detail = ref<string>('')
const submitting = ref<boolean>(false)

async function loadReasons() {
  if (reasons.value.length) return
  loadingReasons.value = true
  try { reasons.value = await getReportReasonsApi() }
  finally { loadingReasons.value = false }
}

watch(() => props.visible, (v) => {
  if (v) { picked.value = ''; detail.value = ''; loadReasons() }
})

function close() { if (!submitting.value) emit('close') }

async function submit() {
  if (!picked.value || submitting.value) return
  if (!props.targetId) { emit('close'); return }
  submitting.value = true
  try {
    if (props.targetType === 'post') await reportPostApi(props.targetId, picked.value, detail.value.trim())
    else await reportCommentApi(props.targetId, picked.value, detail.value.trim())
    uni.showToast({ title: '举报已提交，我们会尽快处理', icon: 'none' })
    emit('done')
    emit('close')
  } catch (e) {
    // 重复举报 / 对象不存在等业务错误，request 已统一 toast
  } finally {
    submitting.value = false
  }
}
</script>

<style lang="scss" scoped>
.report-root { position: fixed; top: 0; left: 0; right: 0; bottom: 0; z-index: 400; }
.report-mask { position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0, 0, 0, 0.45); }
.report-panel {
  position: absolute; left: 0; right: 0; bottom: 0; max-height: 82vh; overflow-y: auto;
  background-color: $edu-surface; border-radius: 32rpx 32rpx 0 0;
  padding: 0 32rpx calc(32rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
}
.rp-handle { width: 72rpx; height: 8rpx; border-radius: 4rpx; background: $edu-outline; margin: 16rpx auto 0; }
.rp-header { display: flex; align-items: center; justify-content: space-between; padding: 24rpx 0 8rpx; }
.rp-title { font-size: 36rpx; font-weight: 700; color: $edu-text-primary; }
.rp-close { font-size: 48rpx; color: $edu-text-hint; line-height: 1; padding: 0 12rpx; }
.rp-label { display: block; font-size: 26rpx; color: $edu-text-secondary; margin: 28rpx 0 16rpx; }
.rp-reasons { display: flex; flex-wrap: wrap; }
.rp-chip {
  font-size: 28rpx; color: $edu-text-secondary; background-color: $edu-surface-variant;
  padding: 14rpx 30rpx; border-radius: 34rpx; margin: 0 20rpx 20rpx 0;
  border: 2rpx solid transparent;
}
.rp-chip-on { color: $edu-primary; background-color: $edu-primary-container; border-color: $edu-primary; font-weight: 600; }
.rp-textarea {
  width: 100%; box-sizing: border-box; min-height: 160rpx; border-radius: 20rpx;
  background-color: $edu-surface-variant; padding: 20rpx 24rpx; font-size: 28rpx; color: $edu-text-primary;
}
.rp-ph { color: $edu-text-hint; font-size: 28rpx; }
.rp-submit {
  margin-top: 36rpx; height: 92rpx; border-radius: 46rpx; display: flex; align-items: center; justify-content: center;
  @include eduBrandGradient;
}
.rp-submit-text { font-size: 32rpx; font-weight: 700; color: #FFFFFF; }
.rp-submit-disabled { opacity: 0.5; }
</style>