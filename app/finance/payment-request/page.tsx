import {requireIdentity} from '@/lib/auth';
import {FINANCE_VIEW} from '@/lib/permissions';
import PaymentRequestModule from './PaymentRequestModule';
export default async function Page(){const actor=await requireIdentity(FINANCE_VIEW);return <PaymentRequestModule actorId={actor.id}/>;}
