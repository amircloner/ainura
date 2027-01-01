import { BlogArchive, archiveMetadata, type TermProps } from "../../archive"

export function generateMetadata(props: TermProps) {
  return archiveMetadata({ ...props, kind: "categories" })
}

export default function Category(props: TermProps) {
  return <BlogArchive {...props} kind="categories" />
}
