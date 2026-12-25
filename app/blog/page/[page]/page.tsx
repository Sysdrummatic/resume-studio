import { Archive, archiveMetadata, validPage } from "../../archive";
type Props = { params: Promise<{ page: string }> };
export async function generateMetadata({ params }: Props) {
  return archiveMetadata(validPage((await params).page));
}
export default async function ArchivePage({ params }: Props) {
  return <Archive page={validPage((await params).page)} />;
}
