import { useState } from 'react';
import { Alert, Button, Field } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { api, download, errorDetails, errorKey } from '@/services/api';

export default function MemberImport({ base, onImported }) {
  const { t } = usePreferences();
  const [file, setFile] = useState(null);
  const [state, setState] = useState({ busy: false });

  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true });
    const form = new FormData();
    form.append('file', file);
    try {
      const { data } = await api.post(`${base}/import`, form);
      setState({ imported: data.data.imported });
      onImported();
    } catch (error) {
      setState({ error: errorKey(error), rows: errorDetails(error) });
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm">{t('member.importHelp')}</p>
      <Button variant="outline" onClick={() => download(`${base}/import-template`, 'members-template.xlsx').catch((e) => setState({ error: errorKey(e) }))}>
        {t('member.template')}
      </Button>
      <Field label={t('member.file')} type="file" accept=".xlsx" onChange={(e) => { setFile(e.target.files[0] ?? null); setState({}); }} />
      {state.error && <Alert>{t(state.error)}</Alert>}
      {state.imported !== undefined && <Alert tone="success">{t('member.imported')} {state.imported}</Alert>}
      {state.rows?.length > 0 && (
        <div className="max-h-60 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead><tr>{['row', 'column', 'problem'].map((k) => <th key={k} className="pr-3">{t(`member.${k}`)}</th>)}</tr></thead>
            <tbody>
              {state.rows.map((r, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="pr-3">{r.row}</td><td className="pr-3">{r.field}</td><td>{r.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex justify-end">
        <Button type="submit" disabled={!file || state.busy}>{t(state.busy ? 'common.loading' : 'member.upload')}</Button>
      </div>
    </form>
  );
}
