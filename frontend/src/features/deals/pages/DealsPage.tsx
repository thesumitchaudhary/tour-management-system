import DashboardFooter from "@/features/dashboard/components/DashboardFooter";
import DashboardHeader from "@/features/dashboard/components/DashboardHeader";
import { useLanguage } from "@/hooks/useLanguage";

const DealsPage = () => {
  const language = useLanguage();
  const { t } = language;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <DashboardHeader t={t} />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-4 py-8 sm:px-6">
        <h2 className="text-2xl font-bold">{t("dashboard.deals")}</h2>
        <p className="text-muted-foreground">{t("deals.empty")}</p>
      </main>
      <DashboardFooter language={language} />
    </div>
  );
};

export default DealsPage;
