import {
    LayoutDashboard, Users, UserCheck, Award, Shield, Mail,
    ClipboardList, ArrowRightLeft, ShieldCheck, DollarSign,
} from 'lucide-react';

export const CLUB_NAV_ITEMS = [
    { icon: LayoutDashboard, label: 'Dashboard', path: '/club', exact: true },
    { icon: Users, label: 'Atletas', path: '/club/atletas' },
    { icon: ShieldCheck, label: 'Padrón', path: '/club/padron' },
    { icon: ArrowRightLeft, label: 'Traspasos', path: '/club/traspasos', showBadge: true, badgeKind: 'traspasos' },
    { icon: UserCheck, label: 'Tutores', path: '/club/tutores' },
    { icon: Award, label: 'Entrenadores', path: '/club/entrenadores' },
    { icon: Shield, label: 'Delegados', path: '/club/delegados' },
    { icon: ClipboardList, label: 'Inscripciones', path: '/club/registro-inscripciones' },
    { icon: DollarSign, label: 'Pagos', path: '/club/pagos' },
    { icon: Mail, label: 'Mensajes', path: '/club/mensajes', showBadge: true, badgeKind: 'mensajes' },
];
