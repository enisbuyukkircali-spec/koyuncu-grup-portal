import {requireIdentity} from '@/lib/auth';
import {FINANCE_VIEW} from '@/lib/permissions';
import PaymentRequestModule from '../PaymentRequestModule';
export default async function Page({params}:{params:Promise<{id:string}>}){const actor=await requireIdentity(FINANCE_VIEW);return <PaymentRequestModule actorId={actor.id} initialId={(await params).id}/>;}
