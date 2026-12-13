<template>
  <!-- 后端关闭广告时整块隐藏 -->
  <view class="ad-banner" v-if="visible">
    <!-- App 端真实 uni-ad -->
    <!-- #ifdef APP-PLUS -->
    <view v-if="adpid && !simulate">
      <ad :adpid="adpid" class="ad-real" />
    </view>
    <!-- #endif -->
    <!-- 微信小程序真实流量主 Banner -->
    <!-- #ifdef MP-WEIXIN -->
    <view v-if="wxAdUnitId && !simulate">
      <ad :ad-unit-id="wxAdUnitId" class="ad-real" />
    </view>
    <!-- #endif -->
    <!-- 模拟广告 -->
    <view class="ad-sim" v-if="simulate || (!adpid && !wxAdUnitId)">
      <view class="sim-card">
        <view class="sim-media">
          <text class="sim-brand">{{ creative.brand }}</text>
          <text class="sim-slogan">{{ creative.slogan }}</text>
        </view>
        <view class="sim-bar">
          <view class="sim-cta"><text class="sim-cta-text">{{ creative.cta }}</text></view>
          <text class="sim-tag">广告</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { AD_SIMULATE } from '@/config/env'
import { fetchAdConfig, isAdEnabledForScene, canShowAd, recordAdShow } from '@/api/ad'

const props = defineProps<{
  unitId?: string
  scene?: string
  sceneCode?: string
  adpid?: string
}>()

const simulate = AD_SIMULATE
const serverOn = ref<boolean>(true)

onMounted(async () => {
  await fetchAdConfig()
  const code = props.sceneCode || 'global'
  serverOn.value = isAdEnabledForScene(code) && canShowAd()
  if (serverOn.value) recordAdShow()
})

const visible = computed(() => serverOn.value)

const wxAdUnitId = computed(() => props.unitId || '')

const CREATIVES = [
  { brand: '网易云课堂', slogan: '限时秒杀 · 好课 1 折起', cta: '立即抢购' },
  { brand: '得到 APP', slogan: '每天听本书，通勤也能涨知识', cta: '免费试听' },
  { brand: 'B 站课堂', slogan: '大学生都在学的编程课', cta: '了解详情' },
  { brand: '菜鸟教程', slogan: '零基础入门，边学边练', cta: '开始学习' },
]
const creative = computed(() => {
  const key = props.scene || props.sceneCode || ''
  let idx = 0
  for (let i = 0; i < key.length; i++) idx += key.charCodeAt(i)
  return CREATIVES[idx % CREATIVES.length]
})
</script>

<style lang="scss" scoped>
.ad-banner { margin: 24rpx 0; }
.ad-real { width: 100%; }
.sim-card { border-radius: 24rpx; overflow: hidden; background: $edu-surface; box-shadow: 0 8rpx 24rpx rgba(0, 0, 0, 0.06); }
.sim-media { height: 200rpx; display: flex; flex-direction: column; justify-content: center; padding: 0 32rpx; background: linear-gradient(135deg, #5B9BFF 0%, #3677EF 100%); }
.sim-brand { font-size: 34rpx; font-weight: 700; color: #FFFFFF; }
.sim-slogan { font-size: 26rpx; color: rgba(255, 255, 255, 0.9); margin-top: 12rpx; }
.sim-bar { display: flex; align-items: center; justify-content: space-between; padding: 20rpx 32rpx; }
.sim-cta { height: 56rpx; padding: 0 28rpx; border-radius: 28rpx; background-color: $edu-primary-container; display: flex; align-items: center; }
.sim-cta-text { font-size: 26rpx; color: $edu-primary; font-weight: 600; }
.sim-tag { font-size: 20rpx; color: $edu-text-hint; }
</style>