// src/api/order.ts
// 我的订单-课程订单：对接真实接口 GET /api/v1/mall/course/order/list（后端已就绪）。
// 积分兑换记录复用 mall.ts 的 getExchangeRecordsApi（GET /api/v1/shop/order/list）。
import { get, v1 } from '@/utils/request'
import { API_READY } from '@/config/apiStatus'
import { toProductUrl } from './mall'

/** 课程订单行（后端 ShopOrder 快照字段） */
export interface CourseOrder {
    orderId: number
    orderNo: string
    courseId: number
    productName: string
    coverUrl: string
    payAmount: number
    paymentMethod: string
    orderStatus: string
    sellerName: string
    createTime: string
}

/** 订单状态 → 中文（PAID/COMPLETED 均视为已购买） */
export function orderStatusText(s: string): string {
    switch (s) {
        case 'PAID':
        case 'COMPLETED': return '已购买'
        case 'PENDING_PAYMENT': return '待支付'
        case 'SHIPPED': return '已发货'
        case 'CANCELLED': return '已取消'
        default: return s || ''
    }
}

/** 支付方式 → 中文（mock 环境后端记 MOCK，展示为微信支付） */
export function payMethodText(m: string): string {
    switch (m) {
        case 'MOCK': return '微信支付'
        case 'OFFLINE': return '线下支付'
        case 'POINTS': return '积分兑换'
        default: return m || '微信支付'
    }
}

/** GET /api/v1/mall/course/order/list —— 我的课程订单（分页，按下单时间倒序） */
export async function getCourseOrdersApi(pageNum = 1, pageSize = 20): Promise<{ list: CourseOrder[]; total: number }> {
    if (!API_READY.mall) return { list: [], total: 0 }
    const body: any = await get(v1('/mall/course/order/list'), { pageNum, pageSize })
    const rows: any[] = (body && Array.isArray(body.rows)) ? body.rows : []
    const list: CourseOrder[] = rows.map((r) => ({
        orderId: r.orderId,
        orderNo: r.orderNo || '',
        courseId: r.productId,
        productName: r.productName || '',
        coverUrl: toProductUrl(r.coverUrl),
        payAmount: Number(r.payAmount || 0),
        paymentMethod: r.paymentMethod || '',
        orderStatus: r.orderStatus || '',
        sellerName: r.sellerName || '',
        createTime: r.createTime || ''
    }))
    return { list, total: Number(body?.total) || list.length }
}