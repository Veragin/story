import { Stack, styled } from '@mui/material';
import { isCode, type TMaybeCode, type TTimeRangeDto } from '@story/protocol';
import type { TInputProps } from '../../../components/inputs/inputTypes';
import { TimeRangeInput } from '../time/TimeRangeInput';
import {
    TIME_RANGE_ENDS,
    type TTimeRange,
    type TTimeRangeEnd,
} from '../time/timeRange';
import { CodeTextArea } from '../../../components/code/CodeTextArea';
import { MaybeCodeTimeInput } from './MaybeCodeTimeInput';

type TProps = TInputProps<TMaybeCode<TTimeRangeDto>> & {
    endHasError?: (end: TTimeRangeEnd) => boolean;
};

const plainRange = ({ start, end }: TTimeRangeDto): TTimeRange | undefined =>
    isCode(start) || isCode(end) ? undefined : { start, end };

export const MaybeCodeTimeRangeInput = ({
    value,
    onChange,
    endHasError = () => false,
    ...props
}: TProps) => {
    if (isCode(value)) {
        return (
            <CodeTextArea
                {...props}
                value={value.code}
                onChange={(code) => onChange({ code })}
            />
        );
    }
    const plain = plainRange(value);
    if (plain) {
        return (
            <TimeRangeInput
                {...props}
                value={plain}
                onChange={onChange}
                endHasError={endHasError}
            />
        );
    }
    return (
        <Stack direction="row" gap={1.5} alignItems="flex-start">
            {TIME_RANGE_ENDS.map(({ key, label }) => (
                <SEnd key={key}>
                    <MaybeCodeTimeInput
                        value={value[key]}
                        onChange={(next) => onChange({ ...value, [key]: next })}
                        hasError={props.hasError || endHasError(key)}
                        disabled={props.disabled}
                        ariaLabel={label()}
                        dataField={
                            props.dataField && `${props.dataField}.${key}`
                        }
                    />
                </SEnd>
            ))}
        </Stack>
    );
};

const SEnd = styled('div')`
    flex: 1;
    min-width: 0;
`;
