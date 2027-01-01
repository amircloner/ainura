import type { ExecArgs } from "@medusajs/framework/types"
import type BlogService from "../modules/blog/service"

export default async function seedBlogCategory({ container }: ExecArgs) {
  await container.resolve<BlogService>("blog").execute({ action: "seed" })
}
