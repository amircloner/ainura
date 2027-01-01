import { BlogArchive, archiveMetadata, type TermProps } from "../../archive"

export function generateMetadata(props: TermProps) {
  return archiveMetadata({ ...props, kind: "tags" })
}

export default function Tag(props: TermProps) {
  return <BlogArchive {...props} kind="tags" />
}
