import React, { useState } from 'react';
import { BioModelsSearch } from './BioModelsSearch';
import { fetchBioModelsSbml } from '../services/bioModelsImport';

interface ExampleGalleryBioModelsPanelProps {
  onImportSBML?: (file: File) => void | Promise<void>;
  onSelect: (code: string, modelName?: string, modelId?: string) => void;
  onClose: () => void;
}

const ExampleGalleryBioModelsPanel: React.FC<ExampleGalleryBioModelsPanelProps> = ({
  onImportSBML,
  onSelect,
  onClose,
}) => {
  const [bioModelsImportError, setBioModelsImportError] = useState<string | null>(null);
  const [bioModelsLoadingId, setBioModelsLoadingId] = useState<string | null>(null);

  return (
    <div className="mb-4">
      <h3 className="text-lg font-medium text-slate-800 dark:text-slate-100 mb-2">BioModels Repository</h3>
      <p className="text-sm text-slate-600 dark:text-slate-300 mb-4">
        Search and import public models directly from the BioModels repository (SBML format).
      </p>
      <div className="p-4 bg-slate-50 dark:bg-slate-900/50 rounded-md border border-slate-200 dark:border-slate-700">
        <BioModelsSearch
          onImportById={async (id) => {
            if (bioModelsLoadingId) return;

            setBioModelsImportError(null);
            setBioModelsLoadingId(id);
            try {
              const { normalizedId, sbmlText } = await fetchBioModelsSbml(id);
              const file = new File([sbmlText], `${normalizedId}.xml`, { type: 'application/xml' });
              if (onImportSBML) {
                await onImportSBML(file);
              } else {
                onSelect(sbmlText, normalizedId, normalizedId);
              }
              onClose();
            } catch (e) {
              console.warn('BioModels quick import failed', e);
              setBioModelsImportError(e instanceof Error ? e.message : String(e));
            } finally {
              setBioModelsLoadingId(null);
            }
          }}
        />
        {bioModelsLoadingId && (
          <div role="status" className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            Importing {bioModelsLoadingId}...
          </div>
        )}
        {bioModelsImportError && (
          <div role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
            {bioModelsImportError}
          </div>
        )}
      </div>
    </div>
  );
};

export default ExampleGalleryBioModelsPanel;
