import { Title } from "@/components";
import { ReportComponent } from "./components/ReportComponent";
import { AtsComponent } from "./components/AtsComponent";

const PageReports = () => {
    return (
        <div className="dark:text-gray-300">
            <Title
                title="Reportes"
                subTitle="Reportes en excel y anexos para el SRI"
            />
            <div className="md:mx-8 py-4">
                {/* Card */}
                <div className="w-full overflow-x-auto rounded-xl border border-line bg-surface p-4 lg:p-8 mt-4">
                    <ReportComponent />
                </div>

                {/* Card ATS */}
                <div className="w-full overflow-x-auto rounded-xl border border-line bg-surface p-4 lg:p-8 mt-4">
                    <AtsComponent />
                </div>
            </div>
        </div>
    )
}

export default PageReports;