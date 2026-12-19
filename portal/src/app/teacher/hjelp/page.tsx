import { HelpPage } from "@/components/guide/HelpPage";
import { pageTitle } from "@/lib/brand";

export const metadata = {
  title: pageTitle("Hjelp"),
};

export default function TeacherHelpPage() {
  return <HelpPage role="teacher" />;
}
