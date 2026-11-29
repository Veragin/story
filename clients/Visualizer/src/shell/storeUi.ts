import { createElement } from 'react';
import type { TReferenceDto } from '@story/protocol';
import { showToast, type TToastVariant } from '@story/shared';
import { ReferencesDialog } from '../features/resourceEditor/ReferencesDialog';
import { modals, type TConfirmOptions } from './modals';

export type TShowReferencesOptions = {
    title: string;
    message?: string;
    references: TReferenceDto[];
};

export type TStoreUi = {
    confirm: (options: TConfirmOptions) => Promise<boolean>;
    alert: (message: string, title?: string) => Promise<void>;
    notify: (message: string, variant?: TToastVariant) => void;
    showReferences: (options: TShowReferencesOptions) => void;
};

export const storeUi: TStoreUi = {
    confirm: modals.confirm,
    alert: modals.alert,
    notify: (message, variant = 'info') => showToast(message, { variant }),
    showReferences: ({ title, message, references }) => {
        modals.open((close) =>
            createElement(ReferencesDialog, {
                title,
                message: message ?? _('Nothing was deleted. Remove these references first:'),
                references,
                onClose: close,
            })
        );
    },
};
