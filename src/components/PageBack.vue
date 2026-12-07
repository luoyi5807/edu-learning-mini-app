<template>
  <view v-if="showBack" class="page-back" :style="{ top: (statusBarHeight + 6) + 'px' }" @tap="goBack">
    <text class="page-back-icon">‹</text>
    <text class="page-back-text">返回</text>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const props = withDefaults(defineProps<{ home?: string }>(), { home: '/pages/index/index' })
const showBack = getCurrentPages().length > 1
const statusBarHeight = ref<number>(uni.getSystemInfoSync().statusBarHeight || 0)

function goBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: props.home })
}
</script>

<style lang="scss" scoped>
.page-back {
  position: fixed; left: 20rpx; z-index: 999;
  display: inline-flex; align-items: center; height: 56rpx; padding: 0 22rpx 0 12rpx;
  border-radius: 28rpx; background-color: rgba(0, 0, 0, 0.30);
}
.page-back-icon { font-size: 42rpx; color: #FFFFFF; line-height: 1; margin-right: 2rpx; }
.page-back-text { font-size: 26rpx; color: #FFFFFF; }
</style>