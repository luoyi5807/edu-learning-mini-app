// src/api/cart.ts
// 课程购物车与多课合并结算：对接真实接口 /api/v1/mall/course/cart/*。
// 后端统一 AjaxResult，业务数据在 body.data；价格/合计由服务端实时计算，前端只展示。
import { get, post, v1 } from '@/utils/request'
import { BASE_URL } from '@/config/env'
import { API_READY } from '@/config/apiStatus'

/* ===================== 数据模型（对齐后端 camelCase 出参） ===================== */
export interface CartItem {
    courseId: number
    courseName: string
    coverUrl: string
    price: number
    valid: boolean
    invalidReason: string | null   // NOT_FOUND / DELISTED / NOT_APPROVED / OWNED_BY_SELF / ALREADY_ENROLLED
}

export interface CartData {
    items: CartItem[]
    count: number
    validCount: number
    totalAmount: number            // 仅累加 valid=true 的课程
}

export interface ConfirmItem {
    courseId: number
    courseName: string
    coverUrl: string
    price: number
    authorId: number
    authorName: string
}

export interface PaymentMethod { code: string; name: string; enabled: boolean; description: string }

export interface ConfirmData {
    orderType: string
    currency: string
    items: ConfirmItem[]
    count: number
    totalAmount: number
    discountAmount: number
    payAmount: number
    hasPendingOrder: boolean
    pendingOrderCount: number
    payMode: string                // mock / offline
    mockPayEnabled: boolean
    paymentMethods: PaymentMethod[]
}

export interface CheckoutOrder { orderId: number; orderNo: string; courseId: number; courseName: string; payAmount: number }
export interface CheckoutResult { payBatchNo: string; totalAmount: number; orders: CheckoutOrder[] }

/** 相对路径补 BASE_URL，完整地址原样透传（与商品封面同一规则） */
function toCoverUrl(path?: string): string {
    if (!path) return ''
    return /^[a-z][a-z\d+\-.]*:\/\//i.test(path) ? path : BASE_URL + path
}

/** 购物车数量变化后广播，ProfilePanel 监听刷新角标 */
function notifyCartChanged() {
    uni.$emit('cart:changed')
}

/* ===================== 购物车增删查 ===================== */

/** GET /api/v1/mall/course/cart/list —— 实时计算有效性与合计 */
export async function getCartListApi(): Promise<CartData> {
    if (!API_READY.courseCart) return { items: [], count: 0, validCount: 0, totalAmount: 0 }
    const body: any = await get(v1('/mall/course/cart/list'))
    const d = (body && body.data) || {}
    const items: CartItem[] = Array.isArray(d.items) ? d.items : []
    items.forEach((it) => {
        it.coverUrl = toCoverUrl(it.coverUrl)
        it.price = Number(it.price) || 0
        it.valid = !!it.valid
    })
    return {
        items,
        count: Number(d.count) || items.length,
        validCount: Number(d.validCount) || 0,
        totalAmount: Number(d.totalAmount) || 0
    }
}

/** POST /add —— 重复加购返回 alreadyExists=true；业务校验失败由 request 统一 toast */
export function addCartApi(courseId: number): Promise<{ courseId: number; alreadyExists: boolean }> {
    return post(v1('/mall/course/cart/add'), { courseId })
        .then((b: any) => { notifyCartChanged(); return (b && b.data) || { courseId, alreadyExists: false } })
}

/** POST /remove —— 幂等 */
export function removeCartApi(courseId: number): Promise<any> {
    return post(v1('/mall/course/cart/remove'), { courseId }).then((r: any) => { notifyCartChanged(); return r })
}

/** POST /clear —— 幂等 */
export function clearCartApi(): Promise<any> {
    return post(v1('/mall/course/cart/clear')).then((r: any) => { notifyCartChanged(); return r })
}

/* ===================== 结算（第 3 步订单确认页使用） ===================== */

/** POST /confirm —— 只校验和计算，不生成订单 */
export async function confirmCartApi(courseIds: number[]): Promise<ConfirmData> {
    const body: any = await post(v1('/mall/course/cart/confirm'), { courseIds })
    const d = (body && body.data) || {}
    ;(d.items || []).forEach((it: ConfirmItem) => { it.coverUrl = toCoverUrl(it.coverUrl); it.price = Number(it.price) || 0 })
    d.payAmount = Number(d.payAmount) || 0
    d.totalAmount = Number(d.totalAmount) || 0
    return d as ConfirmData
}

/** POST /checkout —— 生成同一批次待支付订单（idempotencyKey 由页面在本次结算内复用，防弱网重试重复下单） */
export function checkoutCartApi(courseIds: number[], idempotencyKey?: string): Promise<CheckoutResult> {
    return post(v1('/mall/course/cart/checkout'), { courseIds }, idempotencyKey ? { idempotencyKey } : undefined)
        .then((b: any) => b && b.data)
}

/** POST /mock-pay —— 按批次模拟支付，仅 mall.pay.mode=mock 开放 */
export function mockPayBatchApi(payBatchNo: string, idempotencyKey?: string): Promise<any> {
    return post(v1('/mall/course/cart/mock-pay'), { payBatchNo }, idempotencyKey ? { idempotencyKey } : undefined)
        .then((b: any) => (b && b.data) || b)
}

/** 展示工具：分转元字符串 */
export function yuan(n: number | string | undefined | null): string {
    return Number(n || 0).toFixed(2)
}