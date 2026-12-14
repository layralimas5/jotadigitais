import { Suspense, useMemo } from "react";
import { Navigate, useLocation, useParams } from "react-router-dom";
import { container } from "@/app/container";
import { PreviewStudentPortalService } from "@/application/student-preview";
import { StoreSettingsProvider } from "@/ui/hooks/useStoreSettings";
import { StudentSpinner } from "@/ui/student/components/StudentUi";
import { StudentProtected } from "@/ui/student/StudentLayout";
import { StudentSessionProvider, type StudentPreview } from "@/ui/student/session";
import { HOME_PATH, STUDENTS_PATH, studentPreviewPath } from "../navigation";
import { useAdminSession } from "../session";

const PREVIEW: StudentPreview = { backPath: STUDENTS_PATH };

/**
 * "Ver como aluno": as telas da área do aluno, na mesma aparência, com o curso, a liberação e o progresso desse aluno,
 * lidos pelo acesso do painel. Só leitura e com e-mail e WhatsApp mascarados. Só a desenvolvedora abre.
 */
export default function StudentPreviewRoot() {
  const { userId = "" } = useParams();
  const { state } = useAdminSession();
  const location = useLocation();
  const portal = useMemo(() => new PreviewStudentPortalService(container.admin.course, userId), [userId]);

  if (state.status === "loading") return <StudentSpinner label="Verificando acesso" />;
  if (state.status !== "signed-in") return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  if (state.session.role !== "developer") return <Navigate to={HOME_PATH} replace />;

  return (
    <StoreSettingsProvider>
      <StudentSessionProvider portal={portal} basePath={studentPreviewPath(userId)} preview={PREVIEW}>
        <Suspense fallback={<StudentSpinner />}>
          <StudentProtected />
        </Suspense>
      </StudentSessionProvider>
    </StoreSettingsProvider>
  );
}
