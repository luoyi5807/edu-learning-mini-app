<template>
  <view class="category-page" :class="themeClass">
    <view class="nav-bar" :style="{ paddingTop: statusBarHeight + 'px' }">
      <view class="nav-bar-inner" :style="{ height: navContentHeight + 'px' }">
        <view class="nav-back" @tap="goBack"><text class="back-icon">←</text></view>
        <text class="nav-title">全部分类</text>
      </view>
    </view>
    <view class="nav-placeholder" :style="{ height: navTotalHeight + 'px' }"></view>

    <LoadingState v-if="loading" text="加载中…" />
    <ErrorState v-else-if="error" :message="error" @retry="load" />
    <EmptyState v-else-if="tree.length === 0" text="暂无分类" />
    <view v-else class="cat-tree">
      <view v-for="l1 in tree" :key="l1.categoryId" class="cat-group">
        <view class="cat-group-head" @tap="openCategory(l1)">
          <text class="cat-group-name">{{ l1.categoryName }}</text>
          <text class="cat-group-all">全部 ›</text>
        </view>
        <view class="cat-leaf-grid">
          <view
              v-for="leaf in collectLeafCategories(l1)"
              :key="leaf.categoryId"
              class="cat-leaf"
              @tap="openCategory(leaf)"
          >
            <text class="cat-leaf-name">{{ leaf.categoryName }}</text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import LoadingState from '@/components/LoadingState.vue'
import ErrorState from '@/components/ErrorState.vue'
import EmptyState from '@/components/EmptyState.vue'
import { getCourseCategoryListApi, buildCategoryTree, collectLeafCategories, type CategoryNode } from '@/api/category'
import { useTheme } from '@/composables/useTheme'

const { themeClass } = useTheme()

const statusBarHeight = ref<number>(0)
const navContentHeight = ref<number>(44)
const sysInfo = uni.getSystemInfoSync()
statusBarHeight.value = sysInfo.statusBarHeight || 0
// #ifdef MP-WEIXIN
const menuButton = uni.getMenuButtonBoundingClientRect()
if (menuButton) { navContentHeight.value = (menuButton.top - statusBarHeight.value) * 2 + menuButton.height }
// #endif
const navTotalHeight = computed<number>(() => statusBarHeight.value + navContentHeight.value)

const tree = ref<CategoryNode[]>([])
const loading = ref<boolean>(true)
const error = ref<string>('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    const flat = await getCourseCategoryListApi()
    tree.value = buildCategoryTree(flat)
  } catch (e: any) {
    error.value = (e && (e.msg || e.message)) || '分类加载失败'
  } finally {
    loading.value = false
  }
}

function openCategory(item: CategoryNode) {
  uni.navigateTo({ url: `/pages-sub/search/search?type=2&categoryId=${item.categoryId}` })
}
function goBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/index/index' })
}

onLoad(load)
</script>

<style lang="scss" scoped>
.category-page { min-height: 100vh; box-sizing: border-box; padding: 0 32rpx 60rpx; @include eduPageGradientStrong; }
.nav-bar { position: fixed; top: 0; left: 0; right: 0; z-index: 99; background: var(--edu-surface); }
.nav-bar-inner { display: flex; align-items: center; padding-left: 8rpx; }
.nav-back { width: 72rpx; height: 72rpx; display: flex; align-items: center; justify-content: center; }
.back-icon { font-size: 44rpx; color: $edu-text-primary; }
.nav-title { font-size: 34rpx; font-weight: 700; color: $edu-text-primary; margin-left: 8rpx; }
.cat-tree { margin-top: 24rpx; }
.cat-group { margin-bottom: 40rpx; }
.cat-group-head { display: flex; align-items: center; justify-content: space-between; padding: 8rpx 4rpx 20rpx; }
.cat-group-name { font-size: 34rpx; font-weight: 800; color: $edu-text-primary; }
.cat-group-all { font-size: 26rpx; color: $edu-primary; }
.cat-leaf-grid { display: flex; flex-wrap: wrap; }
.cat-leaf { width: calc(33.333% - 16rpx); box-sizing: border-box; margin: 0 24rpx 24rpx 0; border-radius: 20rpx; padding: 28rpx 16rpx; display: flex; align-items: center; justify-content: center; @include eduSurfaceWash; }
.cat-leaf:nth-child(3n) { margin-right: 0; }
.cat-leaf-name { font-size: 28rpx; font-weight: 600; color: $edu-text-primary; }
.cat-enter { font-size: 24rpx; color: $edu-primary; margin-top: 12rpx; }
</style>