import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type Announcements, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Link } from 'react-router-dom';
import { moveHabit } from '@/domain/habits';
import { currentSchedule, isArchived } from '@/domain/schedule';
import type { Habit } from '@/domain/types';
import { useHabitActions } from '@/state/actions';
import { LedgerView } from '@/app/shell/LedgerView';
import type { Ledger } from '@/state/ledger';
import { Button, IconButton } from '@/ui/Button';
import { cx } from '@/ui/cx';
import { EmptyState, PageHeader, SectionTitle } from '@/ui/Display';
import { useDeleteHabit } from './DeleteHabit';
import { NewHabitButton } from './HabitEditor';
import { HabitInitial } from './HabitCard';
import { CATEGORY_LABEL, describeSchedule } from './habitStyle';

export function HabitsPage() {
  return <LedgerView>{(ledger) => <HabitsView ledger={ledger} />}</LedgerView>;
}

function HabitsView({ ledger }: { ledger: Ledger }) {
  const { restore } = useHabitActions();
  const deletion = useDeleteHabit();
  const active = ledger.habits.filter((h) => !isArchived(h));
  const archived = ledger.habits.filter(isArchived);

  const deleteButton = (h: Habit) => (
    <IconButton icon="trash" tone="danger" label={`Delete ${h.name}`} onClick={() => deletion.ask(h, ledger.today, ledger.stats.totalCheckins(h))} />
  );

  return (
    <div className="flex flex-col gap-7">
      <PageHeader title="All habits" actions={<NewHabitButton className="hidden tablet:inline-flex" />} />
      {active.length === 0 ? (
        <EmptyState icon="list" title="No active habits" action={<NewHabitButton>Add a habit</NewHabitButton>}>
          Archived habits stay below with their history.
        </EmptyState>
      ) : (
        <SortableHabits habits={active} deleteButton={deleteButton} />
      )}

      {archived.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="archived-h">
          <SectionTitle id="archived-h" aside="History is kept">
            Archived
          </SectionTitle>
          <ul className="card m-0 flex list-none flex-col p-0">
            {archived.map((h) => (
              <HabitRow key={h.id} habit={h}>
                <Button size="sm" variant="secondary" icon="restore" onClick={() => restore(h, ledger.today)}>
                  Restore
                </Button>
                {deleteButton(h)}
              </HabitRow>
            ))}
          </ul>
        </section>
      )}
      {deletion.dialog}
    </div>
  );
}

/** Active habits, reordered by dragging the grip (mouse, touch, or Space + arrow keys). */
function SortableHabits({ habits, deleteButton }: { habits: Habit[]; deleteButton: (h: Habit) => React.ReactNode }) {
  const { reorder } = useHabitActions();
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const name = (id: string | number) => habits.find((h) => h.id === id)?.name ?? 'Habit';
  const place = (id: string | number) => `place ${habits.findIndex((h) => h.id === id) + 1} of ${habits.length}`;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${name(active.id)}.`,
    onDragOver: ({ active, over }) => (over ? `${name(active.id)} moved to ${place(over.id)}.` : undefined),
    onDragEnd: ({ active, over }) => (over ? `${name(active.id)} dropped at ${place(over.id)}.` : `${name(active.id)} dropped.`),
    onDragCancel: ({ active }) => `Moving ${name(active.id)} cancelled.`,
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) reorder(moveHabit(habits, String(active.id), String(over.id)));
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: { draggable: 'To move a habit, press Space, use the arrow keys, then press Space again to drop or Escape to cancel.' },
      }}
    >
      <SortableContext items={habits.map((h) => h.id)} strategy={verticalListSortingStrategy}>
        <ul className="card m-0 flex list-none flex-col p-0">
          {habits.map((h) => (
            <SortableHabitRow key={h.id} habit={h}>
              {deleteButton(h)}
            </SortableHabitRow>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function SortableHabitRow({ habit, children }: { habit: Habit; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: habit.id });
  return (
    <HabitRow
      habit={habit}
      rowRef={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform && { ...transform, x: 0 }), transition }}
      dragging={isDragging}
      handle={
        <IconButton
          ref={setActivatorNodeRef}
          icon="grip"
          label={`Move ${habit.name}`}
          className="-ml-2 cursor-grab touch-none active:cursor-grabbing"
          {...attributes}
          {...listeners}
        />
      }
    >
      {children}
    </HabitRow>
  );
}

interface HabitRowProps {
  habit: Habit;
  children: React.ReactNode;
  handle?: React.ReactNode;
  rowRef?: (node: HTMLElement | null) => void;
  style?: React.CSSProperties;
  dragging?: boolean;
}

function HabitRow({ habit, children, handle, rowRef, style, dragging }: HabitRowProps) {
  return (
    <li
      ref={rowRef}
      style={style}
      className={cx(
        'flex items-center gap-3.5 border-t border-line-soft bg-surface px-4 py-3 first:rounded-t-card first:border-t-0 last:rounded-b-card',
        dragging && 'relative z-10 rounded-card shadow-pop',
      )}
    >
      {handle}
      <HabitInitial habit={habit} size={40} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Link to={`/habits/${habit.id}`} className="truncate font-semibold text-ink no-underline hover:underline">
          {habit.name}
        </Link>
        <span className="truncate text-[13px] text-muted">
          {CATEGORY_LABEL[habit.category]} · {describeSchedule(currentSchedule(habit))}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1">{children}</div>
    </li>
  );
}
