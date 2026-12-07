<template>
  <view class="mem-root" v-if="visible">
    <view class="mem-mask" @tap="close"></view>
    <view class="mem-sheet">
      <view class="mem-head">
        <view class="mem-head-text">
          <text class="mem-title">记忆管理</text>
          <text class="mem-sub">阿星会参考这些长期记忆，跨会话生效（最多注入最近 20 条）</text>
        </view>
        <view class="mem-close" @tap="close"><text class="mem-close-icon">✕</text></view>
      </view>

      <view class="mem-add">
        <textarea class="mem-add-input" v-model="draft" placeholder="添加一条记忆，例如：我叫王五，从事软件测试" placeholder-class="mem-ph" :maxlength="500" auto-height />
        <view class="mem-add-btn" :class="{ 'mem-add-btn-disabled': !draft.trim() || saving }" @tap="add">
          <text class="mem-add-btn-text">{{ saving ? '保存中…' : '添加' }}</text>
        </view>
      </view>

      <scroll-view class="mem-list" scroll-y :show-scrollbar="false">
        <LoadingState v-if="loading" text="加载中…" />
        <EmptyState v-else-if="!rows.length" text="还没有记忆，先添加一条吧" />
        <view class="mem-item" v-for="r in rows" :key="r.memoryId">
          <view class="mem-item-main">
            <textarea v-if="editingId === r.memoryId" class="mem-edit-input" v-model="editText" :maxlength="500" auto-height />
            <text v-else class="mem-item-text">{{ r.content }}</text>
            <text class="mem-item-time" v-if="r.createTime">{{ r.createTime }}</text>
          </view>
          <view class="mem-item-actions">
            <block v-if="editingId === r.memoryId">
              <text class="mem-act mem-act-primary" @tap="saveEdit(r)">保存</text>
              <text class="mem-act" @tap="editingId = 0">取消</text>
            </block>
            <block v-else>
              <text class="mem-act" @tap="startEdit(r)">编辑</text>
              <text class="mem-act mem-act-del" @tap="remove(r)">删除</text>
            </block>
          </view>
        </view>
      </scroll-view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import LoadingState from '@/components/LoadingState.vue'
import EmptyState from '@/components/EmptyState.vue'
import { API_READY } from '@/config/apiStatus'
import { listMemoriesApi, addMemoryApi, updateMemoryApi, deleteMemoryApi, type AgentMemoryRow } from '@/api/agent'

const props = defineProps<{ visible: boolean }>()
const emit = defineEmits<{ (e: 'close'): void }>()

const rows = ref<AgentMemoryRow[]>([])
const loading = ref<boolean>(false)
const saving = ref<boolean>(false)
const draft = ref<string>('')
const editingId = ref<number>(0)
const editText = ref<string>('')

function close() { emit('close') }

async function load() {
  if (!API_READY.agent) return
  loading.value = true
  try { rows.value = await listMemoriesApi() }
  catch (e) { /* 网络层已 toast */ }
  finally { loading.value = false }
}

async function add() {
  const c = draft.value.trim()
  if (!c || saving.value) return
  if (c.length > 500) { uni.showToast({ title: '单条最多 500 字', icon: 'none' }); return }
  saving.value = true
  try { await addMemoryApi(c, 'app'); draft.value = ''; await load() }
  catch (e: any) { uni.showToast({ title: (e && (e.msg || e.message)) || '添加失败', icon: 'none' }) }
  finally { saving.value = false }
}

function startEdit(r: AgentMemoryRow) { editingId.value = r.memoryId; editText.value = r.content }
async function saveEdit(r: AgentMemoryRow) {
  const c = editText.value.trim()
  if (!c) return
  try { await updateMemoryApi(r.memoryId, c); editingId.value = 0; await load() }
  catch (e: any) { uni.showToast({ title: (e && (e.msg || e.message)) || '更新失败', icon: 'none' }) }
}
function remove(r: AgentMemoryRow) {
  uni.showModal({
    title: '删除记忆', content: '确认删除这条记忆？', confirmColor: '#D04030',
    success: async (m) => {
      if (!m.confirm) return
      try { await deleteMemoryApi(r.memoryId); await load() }
      catch (e: any) { uni.showToast({ title: (e && (e.msg || e.message)) || '删除失败', icon: 'none' }) }
    }
  })
}

watch(() => props.visible, (v) => { if (v) load() })
</script>

<style lang="scss" scoped>
.mem-root { position: fixed; top: 0; left: 0; right: 0; bottom: 0; z-index: 320; }
.mem-mask { position: absolute; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0, 0, 0, 0.4); }
.mem-sheet {
  position: absolute; left: 0; right: 0; bottom: 0; height: 82vh;
  display: flex; flex-direction: column;
  background-color: $edu-surface; border-radius: 32rpx 32rpx 0 0;
  @include eduPageGradientStrong;
}
.mem-head { display: flex; align-items: flex-start; padding: 32rpx 32rpx 16rpx; }
.mem-head-text { flex: 1; min-width: 0; }
.mem-title { display: block; font-size: 36rpx; font-weight: 700; color: $edu-text-primary; }
.mem-sub { display: block; font-size: 24rpx; color: $edu-text-hint; margin-top: 6rpx; line-height: 1.5; }
.mem-close { width: 64rpx; height: 64rpx; border-radius: 50%; background-color: $edu-surface-variant; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.mem-close-icon { font-size: 32rpx; color: $edu-text-secondary; }

.mem-add { display: flex; align-items: flex-end; padding: 8rpx 32rpx 20rpx; }
.mem-add-input { flex: 1; min-height: 88rpx; max-height: 200rpx; padding: 20rpx 24rpx; box-sizing: border-box; border-radius: 20rpx; background-color: $edu-surface; font-size: 28rpx; color: $edu-text-primary; line-height: 1.5; box-shadow: 0 4rpx 14rpx rgba(0, 0, 0, 0.04); }
.mem-ph { color: $edu-text-hint; font-size: 28rpx; }
.mem-add-btn { width: 132rpx; height: 88rpx; margin-left: 16rpx; border-radius: 20rpx; display: flex; align-items: center; justify-content: center; flex-shrink: 0; @include eduBrandGradient; }
.mem-add-btn-text { font-size: 28rpx; color: #FFFFFF; font-weight: 600; }
.mem-add-btn-disabled { background-color: $edu-surface-variant; .mem-add-btn-text { color: $edu-text-hint; } }

.mem-list { flex: 1; min-height: 0; padding: 0 32rpx calc(24rpx + env(safe-area-inset-bottom)); box-sizing: border-box; }
.mem-item { padding: 24rpx; border-radius: 20rpx; background-color: $edu-surface; box-shadow: 0 4rpx 14rpx rgba(0, 0, 0, 0.04); margin-bottom: 16rpx; }
.mem-item-main { min-width: 0; }
.mem-item-text { font-size: 30rpx; color: $edu-text-primary; line-height: 1.5; word-break: break-all; }
.mem-edit-input { width: 100%; min-height: 120rpx; padding: 16rpx 20rpx; box-sizing: border-box; border-radius: 16rpx; background-color: $edu-surface-variant; font-size: 28rpx; color: $edu-text-primary; line-height: 1.5; }
.mem-item-time { display: block; font-size: 22rpx; color: $edu-text-hint; margin-top: 10rpx; }
.mem-item-actions { display: flex; justify-content: flex-end; margin-top: 16rpx; }
.mem-act { font-size: 26rpx; color: $edu-text-secondary; padding: 8rpx 24rpx; margin-left: 16rpx; border-radius: 30rpx; background-color: $edu-surface-variant; }
.mem-act-primary { color: #FFFFFF; @include eduBrandGradient; }
.mem-act-del { color: #D04030; }
</style>