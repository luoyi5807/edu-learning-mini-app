import { get, post } from '@/utils/request'

// C 端认证接口：RuoYi 复用 sys_user，手机号登录，前缀 /api/v1
const AUTH_API = '/api/v1'

export interface LoginParams {
    phone: string
    password: string
}

export interface RegisterParams {
    phone: string
    password: string
    confirmPassword: string
}

/** 登录响应：业务字段平铺在顶层；token 为裸 UUID(无 Bearer)，无 refreshToken */
export interface LoginResult {
    code: number
    msg: string
    token: string
    expireTime: string
    userId: number
    phonenumber: string
    userName: string
    roles: string[]
    [key: string]: any
}

/** POST /api/v1/login —— { phone, password } */
export function loginApi(params: LoginParams) {
    return post<LoginResult>(`${AUTH_API}/login`, params, { auth: false })
}

/** POST /api/v1/register —— { phone, password, confirmPassword }（需 sys.account.registerUser=true） */
export function registerApi(params: RegisterParams) {
    return post(`${AUTH_API}/register`, params, { auth: false })
}

/** POST /api/v1/logout —— 幂等吊销当前 token */
export function logoutApi() {
    return post(`${AUTH_API}/logout`, undefined, { showError: false })
}

/** 找回密码-申请验证码：POST /api/v1/password/forgot/code（未登录调用）。
 *  手机号未注册也返回成功文案防枚举；联调开启 PASSWORD_RESET_DEV_RETURN_CODE 时额外返回 devCode */
export function sendForgotCodeApi(phone: string): Promise<{ msg: string; expireIn?: number; devCode?: string }> {
    return post(`${AUTH_API}/password/forgot/code`, { phone }, { auth: false })
}

/** 找回密码-重置：POST /api/v1/password/forgot/reset。
 *  成功后服务端吊销该账号全部 Token（reLoginRequired=true），客户端需重新登录 */
export function resetPasswordApi(params: {
    phone: string
    code: string
    newPassword: string
    confirmPassword: string
}): Promise<{ msg: string; reLoginRequired?: boolean }> {
    return post(`${AUTH_API}/password/forgot/reset`, params, { auth: false })
}
