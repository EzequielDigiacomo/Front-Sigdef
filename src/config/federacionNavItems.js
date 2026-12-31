import {
    LayoutDashboard, Users, Trophy, Shield, UserCheck, Award,
    KeyRound, Briefcase, Mail, ClipboardList, ArrowRightLeft, ShieldCheck, DollarSign,
} from 'lucide-react';

export const getFederacionNavItems = (user) => {
    const items = [
        { icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard', exact: true },
        { icon: Shield, label: 'Clubes', path: '/dashboard/clubes' },
        { icon: Users, label: 'Atletas', path: '/dashboard/atletas' },
        { icon: ClipboardList, label: 'Solicitudes', path: '/dashboard/solicitudes' },
        { icon: ShieldCheck, label: 'Padrón', path: '/dashboard/padron' },
        { icon: ArrowRightLeft, label: 'Traspasos', path: '/dashboard/traspasos', showBadge: true, badgeKind: 'traspasos' },
        { icon: Award, label: 'Entrenadores', path: '/dashboard/entrenadores' },
        { icon: Trophy, label: 'Selecciones', path: '/dashboard/selecciones' },
        { icon: Briefcase, label: 'Delegados Club', path: '/dashboard/delegados' },
        { icon: UserCheck, label: 'Tutores', path: '/dashboard/tutores' },
        { icon: ClipboardList, label: 'Registro Inscripciones', path: '/dashboard/registro-inscripciones' },
        { icon: DollarSign, label: 'Pagos', path: '/dashboard/pagos' },
        { icon: Mail, label: 'Mensajes', path: '/dashboard/mensajes', showBadge: true, badgeKind: 'mensajes' },
        { icon: Trophy, label: 'Federación', path: '/dashboard/federacion' },
    ];

    if (user?.role === 'FEDERACION') {
        items.push({ icon: KeyRound, label: 'Logins & Usuarios', path: '/dashboard/usuarios' });
    }

    return items;
};
