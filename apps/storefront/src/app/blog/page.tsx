import { BlogArchive, archiveMetadata, type IndexProps } from "./archive"

export function generateMetadata({ searchParams }: IndexProps) {
  return archiveMetadata({ searchParams })
}

export default function Magazine({ searchParams }: IndexProps) {
  return <BlogArchive searchParams={searchParams} />
}
