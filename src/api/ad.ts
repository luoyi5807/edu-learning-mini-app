// src/api/ad.ts
import { get, v1 } from '@/utils/request'
import { API_READY } from '@/config/apiStatus'
import { logWarn } from '@/utils/logger'

export interface AdSlotInfo {
    slotCode: string
    slotName: string
    takuPlacementId: string
    type: 'splash' | 'reward' | 'native'
    scene: string
    enabled: boolean
    sort: number
    policy: Record<string, any>
}

export interface AdGlobalConfig {
    enabled: boolean
    autoPlayEnabled: boolean
    frequency: { minIntervalSeconds: number; maxPerSession: number; maxPerDay: number }
}

export interface AdConfigData {
    schemaVersion: number
    version: number
    ttlSeconds: number
    global: AdGlobalConfig
    slots: AdSlotInfo[]
    serverTime?: string
}

// ===== 模块单例缓存 =====
let cached: AdConfigData | null = null
let cacheTs = 0
let etag = ''
let fetchPromise: Promise<AdConfigData | null> | null = null

const FREQ_KEY_SHOW_TS = '_ad_lastShowTs'
const FREQ_KEY_SESSION_CNT = '_ad_sessionCount'
const FREQ_KEY_DAY_KEY = '_ad_dayKey'
const FREQ_KEY_DAY_CNT = '_ad_dayCount'
let sessionCount = 0

function getStorageNum(key: string): number {
    try { return Number(uni.getStorageSync(key)) || 0 } catch (e) { return 0 }
}
function setStorage(key: string, val: any) {
    try { uni.setStorageSync(key, String(val)) } catch (e) { logWarn('ad.storage', e) }
}

/** 拉取广告配置（幂等，TTL 内复用缓存） */
export async function fetchAdConfig(force = false): Promise<AdConfigData | null> {
    if (!API_READY.adConfig) return null
    const now = Date.now()
    if (!force && cached && (now - cacheTs) < cached.ttlSeconds * 1000) return cached
    if (fetchPromise) return fetchPromise
    fetchPromise = (async () => {
        try {
            const header: Record<string, string> = {}
            if (etag) header['If-None-Match'] = etag
            const body: any = await get(v1('/ad/config'), undefined, { auth: false, showError: false, header })
            const data: AdConfigData = body?.data || body
            cached = data
            cacheTs = Date.now()
            return data
        } catch {
            // 304/网络失败时复用旧缓存，避免广告位不可用影响主流程
            return cached
        } finally {
            fetchPromise = null
        }
    })()
    return fetchPromise
}

/** 获取已缓存配置（不触发请求） */
export function getAdConfigSync(): AdConfigData | null {
    return cached
}

/** 广告是否对指定场景启用 */
export function isAdEnabledForScene(sceneCode: string): boolean {
    if (!cached) return true // 配置未加载时默认开启，由 AD_SIMULATE 兜底
    if (!cached.global.enabled) return false
    const matched = cached.slots.filter(s => s.type === 'native' && (s.scene === sceneCode || s.scene === 'global'))
    if (matched.length === 0) return true // 无场景特定位 = 按 global 开关
    return matched.some(s => s.enabled)
}

/** 激励视频 slot 是否启用 */
export function isRewardAdEnabled(): boolean {
    if (!cached) return true
    if (!cached.global.enabled) return false
    const slot = cached.slots.find(s => s.type === 'reward')
    return slot ? slot.enabled : true
}

/** 取激励视频的 policy 参数 */
export function getRewardPolicy(): { points: number; dailyLimit: number; minWatchSeconds: number; countdownSeconds: number } {
    const def = { points: 10, dailyLimit: 3, minWatchSeconds: 15, countdownSeconds: 3 }
    if (!cached) return def
    const slot = cached.slots.find(s => s.slotCode === 'video_feed_reward' || s.type === 'reward')
    if (!slot || !slot.policy) return def
    return {
        points: Number(slot.policy.points) || def.points,
        dailyLimit: Number(slot.policy.dailyLimit) || def.dailyLimit,
        minWatchSeconds: Number(slot.policy.minWatchSeconds) || def.minWatchSeconds,
        countdownSeconds: Number(slot.policy.countdownSeconds) || def.countdownSeconds
    }
}

/** 频控检查：是否允许本次展示广告 */
export function canShowAd(): boolean {
    if (!cached) return true
    const freq = cached.global.frequency
    // 最小间隔
    const last = getStorageNum(FREQ_KEY_SHOW_TS)
    if (Date.now() - last < (freq.minIntervalSeconds || 0) * 1000) return false
    // 单次会话上限
    if (sessionCount >= (freq.maxPerSession || Infinity)) return false
    // 每日上限
    const today = new Date().toISOString().slice(0, 10)
    if (getStorage(FREQ_KEY_DAY_KEY) !== today) { setStorage(FREQ_KEY_DAY_KEY, today); setStorage(FREQ_KEY_DAY_CNT, '0') }
    if (getStorageNum(FREQ_KEY_DAY_CNT) >= (freq.maxPerDay || Infinity)) return false
    return true
}

/** 记录一次广告展示（调用后更新频控计数器） */
export function recordAdShow(): void {
    sessionCount++
    setStorage(FREQ_KEY_SHOW_TS, String(Date.now()))
    const today = new Date().toISOString().slice(0, 10)
    if (getStorage(FREQ_KEY_DAY_KEY) !== today) { setStorage(FREQ_KEY_DAY_KEY, today); setStorage(FREQ_KEY_DAY_CNT, '0') }
    setStorage(FREQ_KEY_DAY_CNT, String(getStorageNum(FREQ_KEY_DAY_CNT) + 1))
}

function getStorage(key: string): string {
    try { return String(uni.getStorageSync(key) || '') } catch (e) { return '' }
}