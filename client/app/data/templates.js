export const SKILL_TEMPLATES = [
    {
        id: 'fireball_basic',
        label: '🔥 Cầu Lửa (Cơ bản)',
        description: 'Bắn ra một quả cầu lửa có hiệu ứng hạt, nổ khi va chạm.',
        data: {
            skill_name: 'Fireball',
            mechanic_input: 'Bắn ra một projectile (cầu lửa) bay thẳng với tốc độ 20. Khi trúng mục tiêu thì gây nổ.',
            conditions_input: 'Không có điều kiện đặc biệt.',
            effect_input: 'Projectile: Hạt lửa (flame) bay theo.\nKhi trúng: Nổ lớn (large_explode) và âm thanh nổ.',
            damage_input: 'Gây 10 sát thương khi trúng.',
            cooldown: '3',
            range: '20'
        }
    },
    {
        id: 'ice_bolt',
        label: '❄️ Mũi Tên Băng (Làm chậm)',
        description: 'Bắn ra tia băng làm chậm mục tiêu khi trúng.',
        data: {
            skill_name: 'IceBolt',
            mechanic_input: 'Bắn một mũi tên băng tốc độ 15. Khi trúng thì làm chậm mục tiêu.',
            conditions_input: '',
            effect_input: 'Projectile: Hạt tuyết (snowball).\nKhi trúng: Hiệu ứng potion SLOW cấp 2 trong 3 giây.',
            damage_input: 'Gây 5 sát thương.',
            cooldown: '5',
            range: '25'
        }
    },
    {
        id: 'dash_slash',
        label: '⚔️ Lướt Chém',
        description: 'Lướt về phía trước và chém kẻ địch trên đường đi.',
        data: {
            skill_name: 'DashSlash',
            mechanic_input: 'Người chơi lướt (leap) về phía trước. Gây sát thương cho kẻ địch trên đường lướt hoặc tại điểm đến.',
            conditions_input: 'Mục tiêu phải nằm trên đường thẳng (targetinline).',
            effect_input: 'Hiệu ứng chém (sweep_attack) tại bản thân.',
            damage_input: 'Gây 8 sát thương cho kẻ địch xung quanh bán kính 2 block.',
            cooldown: '8',
            range: '5'
        }
    },
    {
        id: 'summon_minions',
        label: '💀 Triệu Hồi Đệ Tử',
        description: 'Triệu hồi 2 thây ma bảo vệ chủ nhân.',
        data: {
            skill_name: 'SummonZombies',
            mechanic_input: 'Triệu hồi 2 con Zombie con cách bản thân 3 block. Chúng sẽ bảo vệ người chơi.',
            conditions_input: '',
            effect_input: 'Âm thanh zombie rên rỉ. Hạt khói (cloud) khi xuất hiện.',
            damage_input: '',
            mob_name: 'MinionZombie',
            mob_type: 'ZOMBIE',
            mob_health: '20',
            mob_damage: '3',
            mob_options: 'Faction: MySummons\nOptions:\n  FollowRange: 32\n  PreventOtherDrops: true',
            cooldown: '20',
            range: '0'
        }
    },
    {
        id: 'healing_totem',
        label: '💚 Cọc Hồi Máu',
        description: 'Đặt một cọc gỗ hồi máu cho đồng minh xung quanh.',
        data: {
            skill_name: 'HealingTotem',
            mechanic_input: 'Triệu hồi một ArmorStand (cọc gỗ) tồn tại 5 giây. Cọc này sẽ hồi máu cho người chơi xung quanh mỗi giây.',
            conditions_input: '',
            effect_input: 'Hạt trái tim (heart) bay quanh người được hồi máu.',
            damage_input: 'Hồi 2 máu mỗi giây cho đồng minh trong bán kính 5 block.',
            cooldown: '15',
            range: '10'
        }
    }
];
