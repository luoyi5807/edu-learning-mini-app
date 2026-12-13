// src/composables/useRewardedAd.ts
import { AD_REWARDED_VIDEO, AD_REWARDED_PROVIDER, AD_PID_REWARDED, AD_SIMULATE } from '@/config/env'
import { fetchAdConfig, isRewardAdEnabled, getRewardPolicy } from '@/api/ad'

/**
 * 调起激励视频；完整看完 resolve(true)，中途关闭/失败 resolve(false)。
 * 优先级：后端广告位关闭 → resolve(false)；真实广告位 ID > 模拟模式。
 * @param userId 学习用户ID：透传给微信 SSV
 * @param rewardAmount 展示用奖励值（以服务端为准）
 */
export async function showRewardedAd(userId?: string | number, rewardAmount = 10): Promise<boolean> {
    await fetchAdConfig()
    if (!isRewardAdEnabled()) return false
    const policy = getRewardPolicy()
    const adPoints = policy.points || rewardAmount
    const cd = policy.countdownSeconds || 3

    return new Promise((resolve) => {
        // #ifdef APP-PLUS
        if (AD_REWARDED_PROVIDER === 'uniad' && AD_PID_REWARDED) {
            const ad: any = uni.createRewardedVideoAd({ adpid: AD_PID_REWARDED })
            const onClose = (res: any) => { ad.offClose(onClose); resolve(!!(res && res.isEnded)) }
            ad.onError(() => { ad.offClose(onClose); resolve(false) })
            ad.onClose(onClose)
            ad.load().then(() => ad.show()).catch(() => ad.show())
            return
        }
        resolve(false)
        // #endif
        // #ifdef MP-WEIXIN
        if (AD_SIMULATE) {
            uni.showModal({
                title: '模拟广告',
                content: `当前未配置真实广告位，模拟观看 ${adPoints} 积分激励视频？`,
                confirmText: '看完了',
                cancelText: '取消',
                success: (m) => resolve(!!m.confirm)
            })
            return
        }
        if (AD_REWARDED_PROVIDER === 'wx' && AD_REWARDED_VIDEO) {
            const wxApi: any = (globalThis as any).wx
            if (!wxApi) { resolve(false); return }
            const ad: any = wxApi.createRewardedVideoAd({ adUnitId: AD_REWARDED_VIDEO })
            if (userId != null && typeof ad.setServerSideVerificationData === 'function') {
                ad.setServerSideVerificationData({
                    userId: String(userId),
                    rewardItem: '积分',
                    rewardAmount: adPoints,
                    customData: `${Date.now()}`
                })
            }
            const onClose = (res: any) => { ad.offClose(onClose); resolve(!!(res && res.isEnded)) }
            ad.onError(() => { ad.offClose(onClose); resolve(false) })
            ad.onClose(onClose)
            ad.load().then(() => ad.show()).catch(() => ad.show())
            return
        }
        resolve(false)
        // #endif
        // #ifndef MP-WEIXIN
        resolve(false)
        // #endif
    })
}
