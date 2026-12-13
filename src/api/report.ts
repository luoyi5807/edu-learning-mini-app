import { get, post, v1 } from '@/utils/request'
import { API_READY } from '@/config/apiStatus'

/** 举报原因（字典 report_reason） */
export interface ReportReason { code: string; label: string }

/** 兜底原因：接口异常或未就绪时按字典建表脚本的 9 条展示 */
const FALLBACK_REASONS: ReportReason[] = [
    { code: '1', label: '广告引流' },
    { code: '2', label: '色情低俗' },
    { code: '3', label: '辱骂引战' },
    { code: '4', label: '虚假欺诈' },
    { code: '5', label: '违法违规' },
    { code: '6', label: '侵权抄袭' },
    { code: '7', label: '侵犯隐私' },
    { code: '8', label: '无关内容' },
    { code: '9', label: '其他' }
]

/** 举报原因列表：GET /api/v1/report/reasons → {reasons:[{code,label}]}（顶层 reasons） */
export async function getReportReasonsApi(): Promise<ReportReason[]> {
    if (!API_READY.report) return FALLBACK_REASONS.slice()
    try {
        const body: any = await get(v1('/report/reasons'))
        const rows: any[] = Array.isArray(body?.reasons) ? body.reasons : []
        if (!rows.length) return FALLBACK_REASONS.slice()
        return rows.map((r) => ({ code: String(r.code), label: r.label || '' }))
    } catch (e) {
        return FALLBACK_REASONS.slice()
    }
}

/** 举报帖子：POST /api/v1/report/post {postId,reasonCode,detail} → {reportId} */
export function reportPostApi(postId: number, reasonCode: string, detail?: string): Promise<{ reportId: number }> {
    if (!API_READY.report) return Promise.resolve({ reportId: 0 })
    return post(v1('/report/post'), { postId: String(postId), reasonCode, detail: detail || '' })
}

/** 举报评论：POST /api/v1/report/comment {commentId,reasonCode,detail} → {reportId} */
export function reportCommentApi(commentId: number, reasonCode: string, detail?: string): Promise<{ reportId: number }> {
    if (!API_READY.report) return Promise.resolve({ reportId: 0 })
    return post(v1('/report/comment'), { commentId: String(commentId), reasonCode, detail: detail || '' })
}