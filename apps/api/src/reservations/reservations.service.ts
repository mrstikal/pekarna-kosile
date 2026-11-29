import { Injectable } from '@nestjs/common';
import type {
  CreateReservationResultDto,
  MyReservationInput,
  ReservationDetailDto,
  ReservationDto,
  ReservationLinesInput,
  ReservationListQuery,
  ReservationStatusInput,
  StaffReservationInput,
} from '@bakery/contracts';
import type { RequestContext } from '../auth/request-context';
import { ReservationCreateService } from './reservation-create.service';
import { ReservationEditService } from './reservation-edit.service';
import { ReservationQueryService } from './reservation-query.service';
import { ReservationStatusService } from './reservation-status.service';

@Injectable()
export class ReservationsService {
  constructor(
    private readonly creator: ReservationCreateService,
    private readonly editor: ReservationEditService,
    private readonly status: ReservationStatusService,
    private readonly query: ReservationQueryService,
  ) {}

  create(
    ctx: RequestContext,
    input: MyReservationInput | StaffReservationInput,
    channel: 'ONLINE' | 'PHONE' | 'STANDING',
    actorUserId: string | null,
    options?: { standingOrderId?: string | null },
  ): Promise<CreateReservationResultDto> {
    return this.creator.create(ctx, input, channel, actorUserId, options);
  }

  updateLines(ctx: RequestContext, id: string, input: ReservationLinesInput): Promise<ReservationDto> {
    return this.editor.updateLines(ctx, id, input);
  }

  changeStatus(ctx: RequestContext, id: string, input: ReservationStatusInput): Promise<ReservationDto> {
    return this.status.changeStatus(ctx, id, input);
  }

  cancelByCustomer(ctx: RequestContext, id: string): Promise<ReservationDto> {
    return this.status.cancelByCustomer(ctx, id);
  }

  markNoShows(tenantId: string): Promise<number> {
    return this.status.markNoShows(tenantId);
  }

  list(tenantId: string, query: ReservationListQuery): Promise<ReservationDto[]> {
    return this.query.list(tenantId, query);
  }

  get(tenantId: string, id: string): Promise<ReservationDetailDto> {
    return this.query.get(tenantId, id);
  }

  myList(tenantId: string, ctx: RequestContext): Promise<ReservationDto[]> {
    return this.query.myList(tenantId, ctx);
  }
}
