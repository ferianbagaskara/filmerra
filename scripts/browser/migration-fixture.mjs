// Independent expected transformation for synthetic browser upgrade fixtures.
export function expectedMigration(original) {
  if (original.schemaVersion === 2) return original
  const map={S:'P1',A:'P2',B:'P3',C:'P4',D:'P5'}
  return {...original,schemaVersion:2,titles:original.titles.map(({watchPriority,lastWatchedOn,completedOn,runtimeMinutes,seasonProgress,...title})=>{
    const legacy={}
    if(runtimeMinutes!=null)legacy.runtimeMinutes=runtimeMinutes
    if(lastWatchedOn!=null)legacy.lastWatchedOn=lastWatchedOn
    if(completedOn!=null)legacy.completedOn=completedOn
    const archived=(seasonProgress??[]).filter(s=>s.typicalEpisodeMinutes!=null)
      .map(({seasonNumber,typicalEpisodeMinutes})=>({seasonNumber,typicalEpisodeMinutes}))
    if(archived.length)legacy.seasonRuntimes=archived
    return {...title,watchPriority:watchPriority===null?null:map[watchPriority],
      ...(seasonProgress?{seasonProgress:seasonProgress.map(({seasonNumber,episodesWatched,episodeCount})=>({seasonNumber,episodesWatched,episodeCount}))}:{}),
      ...(Object.keys(legacy).length?{legacy}:{})}
  })}
}
