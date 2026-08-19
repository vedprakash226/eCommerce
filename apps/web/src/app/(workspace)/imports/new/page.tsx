import { ImportWizard } from "../../../../components/imports/ImportWizard";
import { PageHeader } from "../../../../components/shared/PageHeader";

export default function NewImportPage() { return <><PageHeader eyebrow="CSV import" title="Import marketplace data" description="Upload, validate, preview, and confirm Meesho or generic CSV data. Unsupported or invalid rows are reported without exposing raw provider errors." /><ImportWizard /></>; }
