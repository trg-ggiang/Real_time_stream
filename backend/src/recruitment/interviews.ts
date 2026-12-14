import { BadRequestException } from '@nestjs/common';
import {
  IsString,
  Matches,
  MaxLength,
  IsOptional,
  IsIn,
  IsInt,
  IsISO8601,
  IsUUID,
  ValidateIf,
} from 'class-validator';

export class InterviewCommand {
  @IsIn(['add', 'cancel', 'replace', 'move', 'decline', 'assign']) action!:
    'add' | 'cancel' | 'replace' | 'move' | 'decline' | 'assign';
  @ValidateIf((o) => ['add', 'assign'].includes(o.action))
  @IsUUID()
  department!: string;
  @ValidateIf((o) => !['add', 'assign'].includes(o.action))
  @IsUUID()
  slot!: string;
  @IsOptional() @IsUUID() session?: string;
  @ValidateIf((o) => o.action === 'replace') @IsUUID() applicant!: string;
  @ValidateIf((o) => o.action === 'move') @IsUUID() destination!: string;
  @ValidateIf((o) => o.action === 'add')
  @IsInt()
  @IsIn([10, 15, 20, 25, 30, 45, 60])
  duration!: number;
  @ValidateIf((o) => o.action === 'add') @IsISO8601() end!: string;
  @ValidateIf((o) => o.action === 'add') @IsISO8601() start!: string;
}
export class InterviewChange {
  @IsUUID() session!: string;
  @IsString() @Matches(/\S/) @MaxLength(500) reason!: string;
}
export type Pending = {
  applicant: string;
  department: string;
  options: string[];
};

// Augmenting paths let an applicant move to another available slot
// when that frees the only possible choice for someone else.
export function matchInterviews(rows: Pending[], department: string) {
  const owners = new Map<string, Pending>();
  function place(row: Pending, seen: Set<string>): boolean {
    for (const slot of row.options) {
      if (seen.has(slot)) continue;
      seen.add(slot);
      const owner = owners.get(slot);
      if (!owner || place(owner, seen)) {
        owners.set(slot, row);
        return true;
      }
    }
    return false;
  }
  const queue = rows
    .filter((r) => r.department === department && r.options.length)
    .sort((a, b) => a.options.length - b.options.length);
  for (const row of queue) place(row, new Set());
  return Array.from(owners, ([slot, row]) => ({
    slot,
    applicant: row.applicant,
  }));
}

export function validateWindow({
  start,
  end,
  duration,
}: Pick<InterviewCommand, 'start' | 'end' | 'duration'>) {
  const from = Date.parse(start),
    until = Date.parse(end);
  const day = (ms: number) => Math.floor((ms + 7 * 3600000) / 86400000);
  if (
    !Number.isFinite(from) ||
    !Number.isFinite(until) ||
    from <= Date.now() ||
    from % 60000 ||
    until % 60000 ||
    day(from) !== day(until) ||
    until <= from
  )
    throw new BadRequestException(
      'Chọn giờ bắt đầu trong tương lai và giờ kết thúc muộn hơn trong cùng ngày.',
    );
  const count = Math.floor((until - from) / (duration * 60000));
  if (
    ![10, 15, 20, 25, 30, 45, 60].includes(duration) ||
    count < 1 ||
    count > 24
  )
    throw new BadRequestException(
      'Chọn thời lượng phù hợp để mở từ 1 đến 24 ca.',
    );
  return count;
}
