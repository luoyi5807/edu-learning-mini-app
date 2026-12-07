import { get, v1 } from '@/utils/request'
import { API_READY } from '@/config/apiStatus'

export interface CategoryNode {
    categoryId: number
    categoryName: string
    parentId?: number
    level?: number
    iconUrl?: string
    sort?: number
    children?: CategoryNode[]
}

function mockArticleCategories(): CategoryNode[] {
    return [
        { categoryId: 1, categoryName: '技术分享' },
        { categoryId: 2, categoryName: '学习心得' },
        { categoryId: 3, categoryName: '项目实战' },
        { categoryId: 4, categoryName: '求职就业' },
        { categoryId: 5, categoryName: '生活随笔' }
    ]
}

function mockCourseCategories(): CategoryNode[] {
    return [
        { categoryId: 1, categoryName: '艺术' },
        { categoryId: 2, categoryName: '商业' },
        { categoryId: 3, categoryName: 'IT 解决方案' }
    ]
}

/** 后端返回 AjaxResult/TableDataInfo：这里兼容 data 与 rows 两种列表出口 */
async function fetchCategoryList(path: string, query?: Record<string, any>): Promise<CategoryNode[]> {
    const res: any = await get(path, query)
    if (!res) return []
    if (Array.isArray(res.data)) return res.data
    if (Array.isArray(res.rows)) return res.rows
    return []
}

/** 文章分类（C 端接口待后端补 /api/v1/category/list，就绪后翻 categories 开关） */
export function getArticleCategoryTreeApi(): Promise<CategoryNode[]> {
    if (!API_READY.categories) return Promise.resolve(mockArticleCategories())
    return fetchCategoryList(v1('/category/list'), { categoryType: 'article' })
}

/** 课程分类（C 端接口待后端补 /api/v1/category/list，就绪后翻 categories 开关） */
export function getCourseCategoryListApi(): Promise<CategoryNode[]> {
    if (!API_READY.categories) return Promise.resolve(mockCourseCategories())
    return fetchCategoryList(v1('/category/list'), { categoryType: 'course' })
}

/** 扁平分类列表 → 树：按 parentId 组装（parentId=0 为根），返回根节点数组。
 *  后端 /category/list 返回的是带 parentId/level 的扁平数组，需前端自行嵌套。 */
export function buildCategoryTree(flat: CategoryNode[]): CategoryNode[] {
    const map = new Map<number, CategoryNode>()
    flat.forEach((n) => map.set(n.categoryId, { ...n, children: [] }))
    const roots: CategoryNode[] = []
    map.forEach((node) => {
        const pid = node.parentId ?? 0
        if (pid && map.has(pid)) map.get(pid)!.children!.push(node)
        else roots.push(node)
    })
    return roots
}

/** 取某节点的叶子分类（最底层、可点进课程的主题）；无子节点则返回自身 */
export function collectLeafCategories(node: CategoryNode): CategoryNode[] {
    if (!node.children || node.children.length === 0) return [node]
    const out: CategoryNode[] = []
    node.children.forEach((c) => out.push(...collectLeafCategories(c)))
    return out
}

/** 整棵树里所有叶子（首页快捷标签用：只展示真正的课程主题，不混入一二级父类） */
export function leafCategories(flat: CategoryNode[]): CategoryNode[] {
    const parentIds = new Set(flat.map((n) => n.parentId ?? 0).filter((p) => p > 0))
    return flat.filter((n) => !parentIds.has(n.categoryId))
}
