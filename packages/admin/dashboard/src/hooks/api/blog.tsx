import type { HttpTypes } from "@medusajs/types"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { sdk } from "../../lib/client"
import { queryKeysFactory } from "../../lib/query-key-factory"
import { usePermissions } from "../../providers/permissions-provider"
import { useIsModuleInstalled } from "./modules"

const posts = queryKeysFactory("blog-posts")
const terms = queryKeysFactory("blog-terms")
const revisions = queryKeysFactory("blog-revisions")

export const useBlogAccess = () => {
  const module = useIsModuleInstalled("blog")
  const { can, isLoading } = usePermissions()
  const { data, ...rest } = useQuery({
    queryKey: ["blog-access"],
    queryFn: () => sdk.admin.blog.access(),
    enabled: module.isInstalled,
    retry: false,
  })
  const server = data?.access
  const isPending = module.isLoading || isLoading || (module.isInstalled && rest.isPending)
  const access: HttpTypes.AdminBlogAccess | undefined =
    module.isInstalled && !isPending && !rest.isError && server
      ? {
          read: server.read && can("blog_post", "read"),
          create: server.create && can("blog_post", "create"),
          update: server.update && can("blog_post", "update"),
          delete: server.delete && can("blog_post", "delete"),
          any: server.any && can("blog_post_any", "update"),
          publish: server.publish && can("blog_publication", "update"),
          taxonomy: server.taxonomy && can("blog_taxonomy", "update"),
          comments: server.comments && can("blog_comment", "update"),
          products: server.products && can("product", "read"),
        }
      : undefined
  return { ...rest, access, isPending, isInstalled: module.isInstalled }
}

export const useBlogPosts = (params: HttpTypes.AdminBlogPostParams) => {
  const { data, ...rest } = useQuery({
    queryKey: posts.list(params),
    queryFn: () => sdk.admin.blog.list(params),
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: true,
  })
  return { ...data, ...rest }
}

export const useBlogPost = (id?: string) => {
  const { data, ...rest } = useQuery({
    queryKey: posts.detail(id ?? ""),
    queryFn: () => sdk.admin.blog.retrieve(id!),
    enabled: !!id,
    gcTime: 0,
    staleTime: 0,
  })
  return { ...data, ...rest }
}

export const useBlogRevisions = (id?: string, params?: HttpTypes.BlogListParams, enabled = true) => {
  const { data, ...rest } = useQuery({
    queryKey: revisions.detail(id ?? "", params),
    queryFn: () => sdk.admin.blog.listRevisions(id!, params),
    enabled: !!id && enabled,
    gcTime: 0,
  })
  return { ...data, ...rest }
}

function usePostMutation<T>(mutationFn: (body: T) => Promise<{ post: HttpTypes.AdminBlogPost }>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: async (data) => {
      const { id } = data.post
      await client.cancelQueries({ queryKey: posts.detail(id) })
      client.setQueryData(posts.detail(id), data)
      await Promise.all([
        client.invalidateQueries({ queryKey: posts.lists() }),
        client.invalidateQueries({ queryKey: revisions.detail(id) }),
        client.invalidateQueries({ queryKey: terms.all }),
      ])
    },
  })
}

export const useCreateBlogPost = () =>
  usePostMutation((body: HttpTypes.AdminCreateBlogPost) => sdk.admin.blog.create(body))

export const useUpdateBlogPost = (id: string) =>
  usePostMutation((body: HttpTypes.AdminUpdateBlogPost) => sdk.admin.blog.update(id, body))

export const useBlogAction = (id: string) =>
  usePostMutation(({ action, ...body }: HttpTypes.AdminBlogActionPayload & { action: HttpTypes.AdminBlogAction }) =>
    sdk.admin.blog.action(id, action, body)
  )

export const useBlogTerms = (kind: HttpTypes.BlogTermKind, params?: HttpTypes.BlogTermParams, enabled = true) => {
  const { data, ...rest } = useQuery({
    queryKey: terms.list({ kind, params }),
    queryFn: () => sdk.admin.blog.listTerms(kind, params),
    enabled,
  })
  return { ...data, ...rest }
}

export const useAllBlogTerms = (kind: HttpTypes.BlogTermKind, enabled = true) => {
  const { data, ...rest } = useQuery({
    queryKey: terms.list({ kind, all: true }),
    queryFn: async ({ signal }) => {
      const result: HttpTypes.BlogTerm[] = []
      while (!signal.aborted) {
        const page = await sdk.admin.blog.listTerms(kind, { limit: 100, offset: result.length })
        result.push(...page.terms)
        if (!page.terms.length || result.length >= page.count) break
      }
      return result
    },
    enabled,
  })
  return { terms: data ?? [], ...rest }
}

export const useCreateBlogTerm = (kind: HttpTypes.BlogTermKind) => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: HttpTypes.AdminCreateBlogTerm) => sdk.admin.blog.createTerm(kind, body),
    onSuccess: () => client.invalidateQueries({ queryKey: terms.all }),
  })
}

export const useUpdateBlogTerm = (kind: HttpTypes.BlogTermKind) => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: HttpTypes.AdminUpdateBlogTerm & { id: string }) =>
      sdk.admin.blog.updateTerm(kind, id, body),
    onSuccess: () => client.invalidateQueries({ queryKey: terms.all }),
  })
}

export const useDeleteBlogTerm = (kind: HttpTypes.BlogTermKind) => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => sdk.admin.blog.deleteTerm(kind, id),
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: terms.all }),
        client.invalidateQueries({ queryKey: posts.all }),
      ]),
  })
}

const comments = queryKeysFactory("blog-comments")

export const useBlogComments = (params: HttpTypes.AdminBlogCommentParams) => {
  const { data, ...rest } = useQuery({
    queryKey: comments.list(params),
    queryFn: () => sdk.admin.blog.listComments(params),
    gcTime: 0,
    staleTime: 0,
  })
  return { ...data, ...rest }
}

export const useModerateBlogComment = () => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string
      body: HttpTypes.AdminModerateBlogComment
    }) => sdk.admin.blog.moderate(id, body),
    onSuccess: () => client.invalidateQueries({ queryKey: comments.all }),
  })
}
