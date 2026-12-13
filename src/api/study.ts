import { get, post, v1 } from '@/utils/request'
import { API_READY } from '@/config/apiStatus'
import { setTodayContentPoints, getTodayContentPoints } from '@/api/points'

export interface StudyWeekItem { date: string; weekday: string; minutes: number }
export interface StudyStats {
    todayMinutes: number
    continuousDays: number
    weekMinutes: StudyWeekItem[]
    completedCourses: number
    noteCount: number
    todoCount: number
    /** 课程 tab：在学门数、累计课程学习时长（分钟） */
    learningCourses: number
    totalCourseMinutes: number
    /** 阅读 tab：本周阅读分钟、本周阅读篇数、今日已读篇数 */
    articleMinutesWeek: number
    readPostsWeek: number
    readPostsToday: number
}

/** 学习数据总览：GET /api/v1/learn/stats（后端字段平铺在顶层） */
export function getStudyStatsApi(): Promise<StudyStats> {
    if (!API_READY.study) {
        return Promise.resolve({
            todayMinutes: 0, continuousDays: 0, weekMinutes: [], completedCourses: 0, noteCount: 0, todoCount: 0,
            learningCourses: 0, totalCourseMinutes: 0, articleMinutesWeek: 0, readPostsWeek: 0, readPostsToday: 0
        })
    }
    return get(v1('/learn/stats')).then((r: any) => ({
        todayMinutes: r?.todayMinutes || 0,
        continuousDays: r?.continuousDays || 0,
        weekMinutes: Array.isArray(r?.weekMinutes) ? r.weekMinutes : [],
        completedCourses: r?.completedCourses || 0,
        noteCount: r?.noteCount || 0,
        todoCount: r?.todoCount || 0,
        learningCourses: r?.learningCourses || 0,
        totalCourseMinutes: r?.totalCourseMinutes || 0,
        articleMinutesWeek: r?.articleMinutesWeek || 0,
        readPostsWeek: r?.readPostsWeek || 0,
        readPostsToday: r?.readPostsToday || 0
    }))
}

/** 课程列表行：GET /api/v1/learn/courses?status=learning|completed */
export interface LearnCourseItem {
    courseId: number
    title: string
    coverUrl: string
    totalLessons: number
    finishedLessons: number
    progressPercent: number
    lastLessonTitle: string
    lastStudyTime: string
}

export async function getLearnCoursesApi(status: 'learning' | 'completed'): Promise<LearnCourseItem[]> {
    if (!API_READY.myCourses) return []
    const mapRow = (r: any): LearnCourseItem => ({
        courseId: Number(r.courseId) || 0,
        title: r.courseTitle || '',
        coverUrl: r.coverUrl || '',
        totalLessons: Number(r.totalLessons) || 0,
        finishedLessons: Number(r.finishedLessons) || 0,
        progressPercent: Number(r.progressPercent) || 0,
        lastLessonTitle: r.lastLessonTitle || '',
        lastStudyTime: r.lastStudyTime || ''
    })
    const body: any = await get(v1('/learn/courses'), { status, pageNum: 1, pageSize: 50 })
    const rows: any[] = Array.isArray(body?.rows) ? body.rows : []
    const list = rows.map<LearnCourseItem>(mapRow)
    // 「在学」需要包含已购/已加入但还没看过的课程：/learn/courses 会过滤掉它们，用 /course/my 兜底补齐
    if (status === 'learning' && API_READY.courseMy) {
        try {
            const myBody: any = await get(v1('/course/my'), { pageNum: 1, pageSize: 50 })
            const enrolled: any[] = Array.isArray(myBody?.rows) ? myBody.rows : []
            const seen = new Set(list.map((c) => c.courseId))
            enrolled.forEach((c: any) => {
                const id = Number(c.courseId)
                if (!id || seen.has(id)) return
                seen.add(id)
                list.push({
                    courseId: id,
                    title: c.courseName || '',
                    coverUrl: c.coverUrl || '',
                    totalLessons: 0,
                    finishedLessons: 0,
                    progressPercent: 0,
                    lastLessonTitle: '',
                    lastStudyTime: c.createTime || ''
                })
            })
        } catch (e) { /* /course/my 失败不影响主列表 */ }
    }
    return list
}

/** POST /api/v1/learn/report 返回 */
export interface StudyReportResult {
    todayMinutes: number
    todaySeconds: number
    awardedPoints: number
    todayContentPoints: number
}

/**
 * 课程小节播放心跳上报：既记学习时长，后端内部又按「累计满 30 秒 +5 分、同一小节每天一次」结算积分。
 * seconds 传「本次新增观看秒数」（不是总时长）；finished=1 表示学完（只增不减）。
 * 短视频不调用（产品已定：短视频不计分）。
 */
export async function reportStudyApi(params: {
    targetType: 'courseVideo' | 'shortVideo'
    videoId: number
    seconds: number
    finished?: number
    duration?: number
}): Promise<StudyReportResult> {
    if (!API_READY.learnReport) {
        return { todayMinutes: 0, todaySeconds: params.seconds, awardedPoints: 0, todayContentPoints: getTodayContentPoints() }
    }
    const body: Record<string, string> = {
        targetType: params.targetType,
        videoId: String(params.videoId),
        seconds: String(params.seconds)
    }
    if (params.finished != null) body.finished = String(params.finished)
    if (params.duration != null) body.duration = String(params.duration)
    const res: any = await post(v1('/learn/report'), body, { showError: false })
    const tcp = Number(res?.todayContentPoints) || 0
    if (res && typeof res.todayContentPoints === 'number') setTodayContentPoints(tcp)
    return {
        todayMinutes: Number(res?.todayMinutes) || 0,
        todaySeconds: Number(res?.todaySeconds) || 0,
        awardedPoints: Number(res?.awardedPoints) || 0,
        todayContentPoints: tcp
    }
}
