import { Alert, AlertTitle, styled } from '@mui/material';
import { observer } from 'mobx-react-lite';
import { spacingCss } from '@story/ui';
import type {
    TClearedReferenceDto,
    TDiagnosticDto,
    TReferenceDto,
} from '@story/protocol';
import { clearedText } from './clearedReferences';
import { BulletList } from '../../components/feedback/BulletList';
import { DiagnosticsList } from './DiagnosticsList';
import { ErrorAlert } from '../../components/feedback/ErrorAlert';
import { ReferenceList } from './ReferenceList';
import type { IConflictSource, IRestoredSource } from './editorSource';
import { RestoredAlert } from './RestoredAlert';
import { StaleAlert } from './StaleAlert';

interface INoticesSource extends IConflictSource, IRestoredSource {
    readonly diagnostics: readonly TDiagnosticDto[];
    readonly references: readonly TReferenceDto[] | null;
    readonly cleared: readonly TClearedReferenceDto[] | null;
    readonly info: string | null;
    readonly loadError: string | null;
    readonly saveError: string | null;
    dismissReferences(): void;
    dismissCleared(): void;
    dismissInfo(): void;
    dismissLoadError(): void;
    dismissSaveError(): void;
}

type TProps = {
    store: INoticesSource;
    what?: string;
    diagnosticsTitle?: string;
};

export const Notices = observer(
    ({ store, what = _('entry'), diagnosticsTitle }: TProps) => {
        const { diagnostics, references, cleared, info } = store;
        return (
            <SNotices>
                <StaleAlert source={store} what={what} />
                <RestoredAlert source={store} />
                <DiagnosticsList
                    diagnostics={diagnostics}
                    title={
                        diagnosticsTitle ??
                        _('Not saved: the change does not type-check')
                    }
                />
                {references && (
                    <Alert severity="error" onClose={store.dismissReferences}>
                        <AlertTitle>
                            {_('Refused: still referenced')}
                        </AlertTitle>
                        {references.length === 0 ? (
                            _('The server did not say where.')
                        ) : (
                            <ReferenceList references={references} />
                        )}
                    </Alert>
                )}
                {cleared && (
                    <Alert
                        severity="info"
                        onClose={store.dismissCleared}
                        data-notice="cleared"
                    >
                        <AlertTitle>
                            {_('Deleted. Values cleared: %d', cleared.length)}
                        </AlertTitle>
                        <BulletList>
                            {cleared.map((ref, i) => (
                                <li key={i}>{clearedText(ref)}</li>
                            ))}
                        </BulletList>
                    </Alert>
                )}
                {info && (
                    <Alert
                        severity="success"
                        onClose={store.dismissInfo}
                        data-notice="info"
                    >
                        {info}
                    </Alert>
                )}
                <ErrorAlert
                    error={store.loadError}
                    onClose={store.dismissLoadError}
                />
                <ErrorAlert
                    error={store.saveError}
                    onClose={store.dismissSaveError}
                />
            </SNotices>
        );
    }
);

const SNotices = styled('div')`
    display: flex;
    flex-direction: column;
    gap: ${spacingCss(1)};
    &:empty {
        display: none;
    }
`;
