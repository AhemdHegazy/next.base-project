import { TeacherLayout } from '@/components/teacher/TeacherLayout';
import { teacherApi } from '@/services/teacherApiService';
import { WorkshopsBrowse, type WorkshopsBrowseApi } from '@/pages/student/WorkshopsPage';

const teacherWorkshopsApi: WorkshopsBrowseApi = {
  list: () => teacherApi.supportingResources.list(),
  fileUrl: (id) => teacherApi.supportingResources.fileUrl(id),
};

export default function TeacherWorkshopsPage() {
  return (
    <TeacherLayout title="المادة الإثرائية">
      <WorkshopsBrowse api={teacherWorkshopsApi} />
    </TeacherLayout>
  );
}
