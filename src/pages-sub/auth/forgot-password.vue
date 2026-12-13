<template>
  <view class="forgot-page" :class="themeClass">
    <!-- 顶部返回 -->
    <view class="nav-back" :style="{ top: statusBarHeight + 8 + 'px' }" @tap="goBack">
      <text class="back-icon">←</text>
    </view>

    <!-- 顶部柔光圆 -->
    <view class="glow-orb"></view>
    <view class="top-spacer"></view>

    <!-- 品牌区 -->
    <view class="brand-area">
      <image class="brand-logo" src="/static/logo.png" mode="aspectFit" />
      <text class="brand-title">找回密码</text>
      <text class="brand-subtitle">验证手机号后设置新密码</text>
    </view>

    <!-- 表单区 -->
    <view class="form-area">
      <!-- 手机号 -->
      <view class="auth-field" :class="{ 'field-focused': userFocused, 'field-error': userError }">
        <view class="field-icon"><text class="icon-text">👤</text></view>
        <input
          class="field-input"
          v-model="phone"
          type="number"
          maxlength="11"
          placeholder="手机号"
          placeholder-class="field-placeholder"
          @focus="userFocused = true"
          @blur="handleUserBlur"
        />
      </view>
      <text v-if="userError" class="error-text">{{ userErrorText }}</text>

      <!-- 验证码 -->
      <view class="auth-field code-field" :class="{ 'field-focused': codeFocused, 'field-error': codeError }">
        <view class="field-icon"><text class="icon-text">💬</text></view>
        <input
          class="field-input"
          v-model="code"
          type="number"
          maxlength="6"
          placeholder="6 位验证码"
          placeholder-class="field-placeholder"
          @focus="codeFocused = true"
          @blur="codeFocused = false"
        />
        <text
          class="code-btn"
          :class="{ 'code-btn-disabled': counting || !isPhoneValid }"
          @tap="handleSendCode"
        >{{ counting ? countdown + 's 后重发' : '获取验证码' }}</text>
      </view>
      <text v-if="codeError" class="error-text">{{ codeErrorText }}</text>

      <!-- 新密码 -->
      <view class="auth-field" :class="{ 'field-focused': pwdFocused, 'field-error': pwdError }">
        <view class="field-icon"><text class="icon-text">🔒</text></view>
        <input
          class="field-input"
          :password="!passwordVisible"
          v-model="newPassword"
          maxlength="20"
          placeholder="新密码（5-20 位）"
          placeholder-class="field-placeholder"
          @focus="pwdFocused = true"
          @blur="handlePwdBlur"
        />
        <view class="eye-btn" @tap="passwordVisible = !passwordVisible">
          <text class="eye-icon">{{ passwordVisible ? '🙈' : '👁' }}</text>
        </view>
      </view>
      <text v-if="pwdError" class="error-text">{{ pwdErrorText }}</text>

      <!-- 确认新密码 -->
      <view class="auth-field" :class="{ 'field-focused': confirmFocused, 'field-error': confirmError }">
        <view class="field-icon"><text class="icon-text">🔑</text></view>
        <input
          class="field-input"
          :password="!confirmVisible"
          v-model="confirmPassword"
          maxlength="20"
          placeholder="确认新密码"
          placeholder-class="field-placeholder"
          @focus="confirmFocused = true"
          @blur="handleConfirmBlur"
        />
        <view class="eye-btn" @tap="confirmVisible = !confirmVisible">
          <text class="eye-icon">{{ confirmVisible ? '🙈' : '👁' }}</text>
        </view>
      </view>
      <text v-if="confirmError" class="error-text">{{ confirmErrorText }}</text>

      <text v-if="pageError" class="error-text">{{ pageError }}</text>

      <!-- 主按钮 -->
      <view
        class="reset-btn"
        :class="{ 'btn-disabled': !isFormValid || loading, 'btn-pressed': btnPressed }"
        @touchstart="btnPressed = true"
        @touchend="btnPressed = false"
        @touchcancel="btnPressed = false"
        @tap="handleReset"
      >
        <text class="btn-text">{{ loading ? '提交中...' : '重置密码' }}</text>
      </view>

      <!-- 提示 -->
      <text class="tip-text">收不到验证码？请确认手机号已注册；验证码连续输错 5 次需重新获取。</text>
    </view>

    <!-- 底部返回登录 -->
    <view class="footer-link">
      <text class="footer-text">想起密码了？</text>
      <text class="login-link" @tap="goToLogin">返回登录</text>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref, computed, onUnmounted } from 'vue'
import { sendForgotCodeApi, resetPasswordApi } from '@/api/auth'
import { useTheme } from '@/composables/useTheme'
import { clearToken } from '@/utils/request'

const { themeClass } = useTheme()

const statusBarHeight = ref<number>(uni.getSystemInfoSync().statusBarHeight || 0)

const phone = ref<string>('')
const code = ref<string>('')
const newPassword = ref<string>('')
const confirmPassword = ref<string>('')

const userFocused = ref<boolean>(false)
const codeFocused = ref<boolean>(false)
const pwdFocused = ref<boolean>(false)
const confirmFocused = ref<boolean>(false)
const userError = ref<boolean>(false)
const userErrorText = ref<string>('')
const codeError = ref<boolean>(false)
const codeErrorText = ref<string>('')
const pwdError = ref<boolean>(false)
const pwdErrorText = ref<string>('')
const confirmError = ref<boolean>(false)
const confirmErrorText = ref<string>('')
const passwordVisible = ref<boolean>(false)
const confirmVisible = ref<boolean>(false)
const btnPressed = ref<boolean>(false)
const loading = ref<boolean>(false)
const pageError = ref<string>('')

const RESEND_SECONDS = 60
const counting = ref<boolean>(false)
const countdown = ref<number>(0)
let timer: any = null

const isPhoneValid = computed<boolean>(() => /^1[3-9]\d{9}$/.test(phone.value))
const isFormValid = computed<boolean>(() =>
  isPhoneValid.value &&
  /^\d{6}$/.test(code.value) &&
  newPassword.value.length >= 5 && newPassword.value.length <= 20 &&
  confirmPassword.value.length > 0
)

function validatePhone(): boolean {
  if (!phone.value) { userErrorText.value = '手机号不能为空'; userError.value = true; return false }
  if (!isPhoneValid.value) { userErrorText.value = '请输入正确的手机号'; userError.value = true; return false }
  userError.value = false
  return true
}
function validatePassword(): boolean {
  if (!newPassword.value) { pwdErrorText.value = '请输入新密码'; pwdError.value = true; return false }
  if (newPassword.value.length < 5 || newPassword.value.length > 20) { pwdErrorText.value = '密码需 5-20 位'; pwdError.value = true; return false }
  pwdError.value = false
  return true
}
function validateConfirm(): boolean {
  if (!confirmPassword.value) { confirmErrorText.value = '请再次输入新密码'; confirmError.value = true; return false }
  if (confirmPassword.value !== newPassword.value) { confirmErrorText.value = '两次输入的新密码不一致'; confirmError.value = true; return false }
  confirmError.value = false
  return true
}

function handleUserBlur() { userFocused.value = false; if (phone.value) validatePhone() }
function handlePwdBlur() { pwdFocused.value = false; if (newPassword.value) validatePassword() }
function handleConfirmBlur() { confirmFocused.value = false; if (confirmPassword.value) validateConfirm() }

function startCountdown() {
  counting.value = true
  countdown.value = RESEND_SECONDS
  timer = setInterval(() => {
    countdown.value -= 1
    if (countdown.value <= 0) { clearInterval(timer); timer = null; counting.value = false }
  }, 1000)
}
onUnmounted(() => { if (timer) clearInterval(timer) })

async function handleSendCode() {
  if (counting.value) return
  pageError.value = ''
  if (!validatePhone()) return
  try {
    const res: any = await sendForgotCodeApi(phone.value)
    uni.showToast({ title: '验证码已发送', icon: 'none' })
    // 联调环境后端回传 devCode 时自动填入，省去查日志
    if (res && res.devCode) code.value = String(res.devCode)
    startCountdown()
  } catch (e: any) {
    pageError.value = (e && e.msg) ? e.msg : '验证码发送失败，请稍后重试'
  }
}

async function handleReset() {
  if (loading.value) return
  pageError.value = ''
  if (!validatePhone()) return
  if (!/^\d{6}$/.test(code.value)) { codeErrorText.value = '请输入 6 位数字验证码'; codeError.value = true; return }
  codeError.value = false
  if (!validatePassword()) return
  if (!validateConfirm()) return
  loading.value = true
  try {
    await resetPasswordApi({
      phone: phone.value,
      code: code.value,
      newPassword: newPassword.value,
      confirmPassword: confirmPassword.value
    })
    clearToken()
    uni.showToast({ title: '重置成功，请重新登录', icon: 'success', duration: 1000 })
    setTimeout(() => { uni.navigateBack() }, 1000)
  } catch (e: any) {
    pageError.value = (e && e.msg) ? e.msg : '重置失败，请稍后重试'
    loading.value = false
  }
}

function goBack() {
  const pages = getCurrentPages()
  if (pages.length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages-sub/auth/login' })
}
function goToLogin() { uni.navigateBack() }
</script>

<style lang="scss" scoped>
.forgot-page {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  min-height: 100vh;
  box-sizing: border-box;
  padding: 0 56rpx;
  overflow: hidden;
  @include eduPageGradientStrong;
}

.nav-back { position: fixed; left: 24rpx; z-index: 10; width: 72rpx; height: 72rpx; display: flex; align-items: center; justify-content: center; }
.back-icon { font-size: 44rpx; color: $edu-text-primary; }

.glow-orb { @include eduGlowOrb(600rpx); top: 16rpx; left: 50%; transform: translateX(-50%); z-index: 0; }
.top-spacer { height: 120rpx; flex-shrink: 0; }

.brand-area { position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center; margin-bottom: 20rpx; }
.brand-logo { width: 128rpx; height: 128rpx; border-radius: 24rpx; margin-bottom: 32rpx; }
.brand-title { font-size: 52rpx; font-weight: 700; color: $edu-text-primary; margin-bottom: 16rpx; }
.brand-subtitle { font-size: 28rpx; color: $edu-text-secondary; }

.form-area { position: relative; z-index: 1; width: 100%; }

.auth-field {
  display: flex;
  align-items: center;
  width: 100%;
  height: 96rpx;
  border-radius: 48rpx;
  border: 2rpx solid $edu-divider;
  padding: 0 28rpx;
  box-sizing: border-box;
  margin-top: 28rpx;
  transition: border-color 0.2s;
  @include eduSurfaceWash;
}
.field-focused { border-color: $edu-primary; }
.field-error { border-color: $edu-accent-coral; }
.code-field { padding-right: 12rpx; }

.field-icon { width: 44rpx; display: flex; align-items: center; justify-content: center; margin-right: 16rpx; }
.icon-text { font-size: 32rpx; }
.field-input { flex: 1; height: 96rpx; line-height: 96rpx; font-size: 30rpx; color: $edu-text-primary; background: transparent; border: none; }
.field-placeholder { color: $edu-text-hint; font-size: 30rpx; }
.eye-btn { width: 64rpx; height: 96rpx; display: flex; align-items: center; justify-content: center; }
.eye-icon { font-size: 32rpx; }

.code-btn {
  flex-shrink: 0;
  font-size: 28rpx;
  font-weight: 600;
  color: $edu-primary;
  padding: 0 20rpx;
  height: 96rpx;
  line-height: 96rpx;
}
.code-btn-disabled { color: $edu-text-hint; }

.error-text { display: block; font-size: 26rpx; color: $edu-error-text; margin-top: 12rpx; padding-left: 40rpx; }

.reset-btn {
  width: 100%;
  height: 96rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 48rpx;
  margin-top: 40rpx;
  transition: all 0.15s;
  @include eduBrandGradient;
  box-shadow: 0 8rpx 24rpx rgba(54, 119, 239, 0.3);
}
.btn-pressed { background: linear-gradient(135deg, #3677EF 0%, #2A5FD0 100%); }
.btn-disabled { background: $edu-divider; box-shadow: none; .btn-text { color: $edu-text-hint; } }
.btn-text { font-size: 32rpx; font-weight: 600; color: #FFFFFF; }

.tip-text { display: block; font-size: 24rpx; color: $edu-text-hint; line-height: 1.6; margin-top: 28rpx; padding: 0 8rpx; }

.footer-link { position: relative; z-index: 1; display: flex; align-items: center; justify-content: center; margin-top: 28rpx; padding-bottom: 80rpx; }
.footer-text { font-size: 28rpx; color: $edu-text-secondary; }
.login-link { font-size: 28rpx; color: $edu-primary; font-weight: 600; margin-left: 8rpx; }
</style>