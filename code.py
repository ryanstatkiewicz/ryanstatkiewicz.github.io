from pathlib import Path
import pandas as pd
import numpy as np
import matplotlib.pyplot as plt

# Put this script beside the GT folder. Each cell-line folder contains its CSVs.
DATA_DIR = Path(__file__).resolve().parent / 'GT'
OUT = Path(__file__).resolve().parent / 'milestone2_output'
OUT.mkdir(exist_ok=True)

CELL_LINES = ['MDA-MB-231', 'U87', 'HEK293T', 'MCF10A']
COLORS = {'MDA-MB-231': '#173F7A', 'U87': '#A34A00',
          'HEK293T': '#17652A', 'MCF10A': '#693678'}
# Distinct marker shapes make cell lines recognizable even without color.
MARKERS = {'MDA-MB-231': 'o', 'U87': 's',
           'HEK293T': '^', 'MCF10A': 'D'}

frames = []
field_counts = {}
required = ['frame_t', 'track_id', 'IS_DIVISION', 'position_x_t', 'position_y_t']
for cell_line in CELL_LINES:
    folder = DATA_DIR / cell_line
    if not folder.is_dir():
        raise FileNotFoundError(f'Missing cell-line folder: {folder}')
    paths = sorted(folder.glob('*.csv'))
    if not paths:
        raise FileNotFoundError(f'No CSV files in: {folder}')
    field_counts[cell_line] = len(paths)
    for path in paths:
        df = pd.read_csv(path)
        missing = [c for c in required if c not in df.columns]
        if missing:
            raise ValueError(f'{path} is missing columns: {missing}')
        df['cell_line'] = cell_line
        df['source_file'] = path.name
        df['field_id'] = f'{cell_line}/{path.name}'
        frames.append(df)

data = pd.concat(frames, ignore_index=True)
for c in ['frame_t', 'track_id', 'position_x_t', 'position_y_t']:
    data[c] = pd.to_numeric(data[c], errors='coerce')
data['IS_DIVISION'] = data['IS_DIVISION'].astype(str).str.lower().eq('true')

# Each track ID is local to its field, so group by field AND track ID.
tracks = (data.dropna(subset=['frame_t', 'track_id'])
          .groupby(['cell_line', 'field_id', 'track_id'], observed=True)
          .agg(first_frame=('frame_t', 'min'), last_frame=('frame_t', 'max'),
               observed_frames=('frame_t', 'nunique'))
          .reset_index())
tracks['duration_frames'] = tracks['last_frame'] - tracks['first_frame'] + 1

# Count distinct division events by field, frame, and dividing cell ID.
# This prevents duplicate records of the same event from inflating counts.
divisions = data.loc[data['IS_DIVISION']].copy()
if 'cell_id' in divisions.columns:
    divisions = divisions.drop_duplicates(['field_id', 'frame_t', 'cell_id'])
else:
    divisions = divisions.drop_duplicates(['field_id', 'frame_t', 'track_id'])
counts = divisions.groupby('cell_line').size().reindex(CELL_LINES, fill_value=0)

summary = pd.DataFrame({
    'cell_line': CELL_LINES,
    'fields': [field_counts[k] for k in CELL_LINES],
    'observations': [int((data.cell_line == k).sum()) for k in CELL_LINES],
    'tracks': [int((tracks.cell_line == k).sum()) for k in CELL_LINES],
    'division_events': [int(counts[k]) for k in CELL_LINES],
})
summary.to_csv(OUT / 'dataset_summary.csv', index=False)
print(summary.to_string(index=False))

# Use a common frame (frame 0) for a readable spatial comparison.
# This displays all cells from all fields at that frame, not a random sample.
frame_zero = data.loc[data['frame_t'].eq(0)].dropna(subset=['position_x_t', 'position_y_t'])
if frame_zero.empty:
    first = data['frame_t'].min()
    frame_zero = data.loc[data['frame_t'].eq(first)].dropna(subset=['position_x_t', 'position_y_t'])

fig, axes = plt.subplots(2, 2, figsize=(16, 11), constrained_layout=True)
ax = axes[0, 0]
for line in CELL_LINES:
    s = frame_zero[frame_zero.cell_line == line]
    ax.scatter(s.position_x_t, s.position_y_t, s=20, alpha=.85,
               marker=MARKERS[line], color=COLORS[line],
               label=f'{line} (n={len(s):,})', rasterized=True)
ax.set(title=f'Cell positions at frame {int(frame_zero.frame_t.iloc[0])}',
       xlabel='X position', ylabel='Y position')
ax.invert_yaxis()
ax.legend(fontsize=8, markerscale=2)

ax = axes[0, 1]
ax.bar(counts.index, counts.values, color=[COLORS[k] for k in counts.index])
ax.set(title='Observed cell division events by cell line', ylabel='Division events', xlabel='Cell line')
ax.tick_params(axis='x', rotation=15)
for i, val in enumerate(counts.values):
    ax.text(i, val, str(val), ha='center', va='bottom', fontsize=9)

ax = axes[1, 0]
bins = np.histogram_bin_edges(tracks.duration_frames, bins=35)
for line in CELL_LINES:
    s = tracks.loc[tracks.cell_line == line, 'duration_frames']
    ax.hist(s, bins=bins, histtype='step', linewidth=2,
            color=COLORS[line], label=f'{line} (n={len(s):,})')
ax.set(title='Track duration distribution', xlabel='Duration (frames)', ylabel='Number of tracks')
ax.legend(fontsize=8)

ax = axes[1, 1]
per_field = (divisions.groupby(['cell_line', 'field_id']).size()
             .rename('events').reset_index())
# Include fields with no events.
all_fields = data[['cell_line', 'field_id']].drop_duplicates()
per_field = all_fields.merge(per_field, on=['cell_line', 'field_id'], how='left').fillna({'events': 0})
values = [per_field.loc[per_field.cell_line == k, 'events'].values for k in CELL_LINES]
bp = ax.boxplot(values, tick_labels=CELL_LINES, patch_artist=True)
for patch, line in zip(bp['boxes'], CELL_LINES):
    patch.set_facecolor(COLORS[line]); patch.set_alpha(.6)
ax.set(title='Variation in division events across fields', ylabel='Division events per field')
ax.tick_params(axis='x', rotation=15)
fig.suptitle(f'Cell Behavior Dashboard | Ground Truth Data | {sum(field_counts.values())} Fields', fontsize=17)
fig.savefig(OUT / 'dashboard.png', dpi=200, bbox_inches='tight')
plt.close(fig)

# Failed prototype 1: all frames plotted in one scatter plot -> overplotting.
fig, ax = plt.subplots(figsize=(10, 7))
for line in CELL_LINES:
    s = data[data.cell_line == line].dropna(subset=['position_x_t', 'position_y_t'])
    ax.scatter(s.position_x_t, s.position_y_t, s=4, alpha=.15,
               color=COLORS[line], label=line, rasterized=True)
ax.set(title='FAILED PROTOTYPE: All observations across all frames',
       xlabel='X position', ylabel='Y position')
ax.invert_yaxis(); ax.legend()
fig.savefig(OUT / 'failed_scatter_overplotting.png', dpi=160, bbox_inches='tight')
plt.close(fig)

# Failed prototype 2: every track shown separately -> too many categories.
fig, ax = plt.subplots(figsize=(13, 5))
subset = tracks.sort_values('duration_frames', ascending=False).head(200)
ax.bar(np.arange(len(subset)), subset.duration_frames, width=1)
ax.set(title='FAILED PROTOTYPE: 200 individual track durations',
       xlabel='Individual tracks (too many labels)', ylabel='Duration (frames)')
fig.savefig(OUT / 'failed_individual_tracks.png', dpi=160, bbox_inches='tight')
plt.close(fig)

print('\nSaved dashboard, failed prototypes, and dataset summary to:', OUT)
