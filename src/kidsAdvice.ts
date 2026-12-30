import {activity,localDay} from './activities.ts'

type Plan={title:string,start:string,allDay:boolean}
const eastern={timeZone:'America/New_York'}
const hour=new Intl.DateTimeFormat('en-GB',{...eastern,hour:'numeric',hourCycle:'h23'})
const time=new Intl.DateTimeFormat('en-US',{...eastern,hour:'numeric',minute:'2-digit'})
const weekday=new Intl.DateTimeFormat('en-US',{...eastern,weekday:'long'})
export function morningRoutine(now:number){
  const h=Number(hour.format(now))
  return h>=5&&h<11
}

// Only future starts from the visible week. A timed activity takes precedence
// over a notice on the same date. "My day" never repeats an ongoing event.
export function nextForChild<T extends Plan>(events:T[],now:number){
  const today=localDay.format(now)
  let next:T|undefined
  let date=''
  for(const event of events){
    const start=Date.parse(event.start)
    if(!Number.isFinite(start)||(event.allDay?event.start<=today:start<=now))continue
    const day=event.allDay?event.start:localDay.format(start)
    if(!next||day<date||day===date&&!event.allDay&&(next.allDay||start<Date.parse(next.start))){
      next=event
      date=day
    }
  }
  return next
}

// Count Eastern calendar dates, including the 23- and 25-hour days.
function daysUntil(event:Plan,now:number){
  const date=event.allDay?event.start:localDay.format(Date.parse(event.start))
  return (Date.parse(date)-Date.parse(localDay.format(now)))/86400000
}

export function childSentence(event:Plan,now:number,hasToday:boolean,notice:boolean,partial:boolean){
  const days=daysUntil(event,now)
  const start=Date.parse(event.start+(event.allDay?'T12:00Z':''))
  const lead=days>0&&!partial&&!hasToday?'Nothing on your calendar today. ':''
  const day=days===0?'Today':days===1?'Tomorrow':'In '+days+' days'
  const before=lead+day+(notice||event.allDay?', your calendar says “':', you have ')
  const end=notice||event.allDay?'”':''
  const at=event.allDay?'':' at '+time.format(start)
  const stop=/[.!?]$/.test(event.title)&&!end?'':'.'
  const after=days>1?end+stop+' That’s '+weekday.format(start)+at+'.':end+at+(at?'.':stop)
  return {before,after}
}

// Pair a read-aloud thought with an activity a young child can actually do.
export type Idea={thought:string,challenge:string}
const draw={thought:'You can start with a sketch and see where it leads.',challenge:'Draw a squiggle. Can you turn it into a silly animal?'}
const play:Idea[]=[
  draw,
  {thought:'A triangle has three sides and three corners.',challenge:'Find a triangle in the room. Trace its sides in the air.'},
  {thought:'Your name starts with a special sound.',challenge:'Say your name slowly. Find a word that starts the same way.'},
  {thought:'Big and small things can make the same shape.',challenge:'Find two circles. Which one is bigger?'},
  {thought:'A pattern is something that repeats.',challenge:'Clap, tap, tap. Clap, tap, tap. What comes next?'},
  {thought:'A tiny seed can grow into a tall tree.',challenge:'Curl up like a seed. Slowly grow branches with your arms.'},
  {thought:'Two pairs make four.',challenge:'Hold up two fingers on each hand. Count them all together.'}
]
const quiet:Idea[]=[
  {thought:'A story can start with just one word.',challenge:'Whisper a word to a grown-up. Take turns adding to the story.'},
  {thought:'You can make a picture in your mind.',challenge:'Close your eyes and imagine a purple cat. What would you name it?'},
  {thought:'Even a quiet room has tiny sounds.',challenge:'Be a listening detective. Can you hear two different sounds?'},
  {thought:'Some words rhyme. They sound alike at the end.',challenge:'Cat, hat, bat! Can you make up a silly word that rhymes too?'},
  {thought:'Your fingers can tell a story.',challenge:'Make two little finger puppets. Let them say good night to each other.'}
]
const quietPlay:Record<string,Idea>={
  Gymnastics:{thought:'Your fingers can be tiny gymnasts.',challenge:'Can two fingers tiptoe along an imaginary balance beam?'},
  School:{thought:'Your name is made of letters.',challenge:'Trace the first letter in the air. Can a grown-up guess it?'},
  Library:{thought:'A picture can tell a whole story.',challenge:'Pick a page and tell a stuffed animal what you see.'},
  Sports:{thought:'Teammates can cheer without a sound.',challenge:'Make up a secret hand sign that means “great job!”'},
  Music:{thought:'You can feel a hum tickle your lips.',challenge:'Hum a tiny tune like a sleepy bee.'},
  Birthday:{thought:'Kind words can be a gift.',challenge:'Think of one thing you love about the birthday person.'},
  Travel:{thought:'You can travel in your imagination.',challenge:'Close your eyes and picture a train ride through the clouds.'}
}
const activities:Record<string,{prep:string,ideas:Idea[]}>={
  Gymnastics:{prep:'Can you find your gymnastics clothes and water bottle?',ideas:[
    {thought:'Your arms can help you balance.',challenge:'Stand like a star with both feet down. Stretch your arms out wide!'},
    {thought:'You can make shapes with your body.',challenge:'Make a tall letter I. Now open your arms to make a T.'}]},
  School:{prep:'Peek in your bag with a grown-up. What do you need for school?',ideas:[
    {thought:'Every book has a first page.',challenge:'Pick a book and find the first letter of your name.'},
    {thought:'You can count things you hear, too.',challenge:'Ask someone to clap a few times. Count the claps!'}]},
  Library:{prep:'Look for books to bring back with a grown-up.',ideas:[
    {thought:'Pictures tell stories, too.',challenge:'Look at a book cover. Guess what happens inside.'},
    {thought:'An illustrator makes pictures for a story.',challenge:'Draw a cover for a book about your favorite animal.'}]},
  Sports:{prep:'Ask a grown-up to help you fill your water bottle.',ideas:[
    {thought:'A team works together.',challenge:'Invent a cheer and teach it to someone.'},
    {thought:'A ball is round like a globe.',challenge:'Look for three round things. Which ones could roll?'}]},
  Music:{prep:'Warm up with a little hum.',ideas:[
    {thought:'Music can be loud or soft.',challenge:'Tap your knees like tiny raindrops. Now try big drops!'},
    {thought:'A beat is like a steady heartbeat.',challenge:'Clap four slow beats. Can you do four fast ones?'}]},
  Meal:{prep:'Remember to wash your hands before you eat.',ideas:[
    {thought:'Our tongues help us taste food.',challenge:'Think of something sweet and something sour.'},
    {thought:'Food comes in lots of colors.',challenge:'Can you name a red food, a green food and a yellow food?'}]},
  Birthday:{prep:'Think of a kind birthday wish.',ideas:[
    {thought:'A drawing can be a gift.',challenge:'Draw a cake with your favorite colors.'},draw]},
  Travel:{prep:'Pick one small thing to bring and ask a grown-up if it can come.',ideas:[draw,play[3]]},
  Appointment:{prep:'Think of one thing you want to ask when you get there.',ideas:[play[6],play[3]]},
  Pickup:{prep:'What came with you? Check for your things with a grown-up.',ideas:[play[6],play[2]]},
  Call:{prep:'Think of one happy thing to share.',ideas:[quiet[0],quiet[3]]}
}

export function childAdvice(event:Plan|undefined,now:number,index:number,override='',notice=false){
  const day=localDay.format(now)
  const h=Number(hour.format(now))
  const calm=h<5||h>=19
  const days=event?daysUntil(event,now):undefined
  const soon=event&&!event.allDay&&Date.parse(event.start)-now<=30*60000
  const kind=event?override||activity(event.title,notice):''
  const closed=event&&/\b(no school|school closed|school closure|winter break|spring break)\b/i.test(event.title)
  const topic=closed?undefined:activities[kind]
  const today=days===0
  const tomorrow=days===1
  const getReady=event&&!notice&&!closed&&(today||tomorrow&&h>=17)
  let prep=''
  if(closed)prep='The calendar says school is taking a break. Ask a grown-up what the plan is.'
  else if(getReady){
    prep=topic?.prep??'Ask a grown-up what you might need to bring.'
    if(!today)prep=({
      School:'What goes in your bag for school tomorrow? Take a peek with a grown-up.',
      Gymnastics:'Can you set out your gymnastics clothes for tomorrow?',
      Library:'Find a book to bring back tomorrow.',
      Sports:'Pick a spot for your water bottle so it’s easy to find tomorrow.',
      Music:'Think of a song you’d love to hear tomorrow.',
      Birthday:'What birthday wish could you share tomorrow?'
    } as Record<string,string>)[kind]??'What would you like to know about tomorrow? Ask a grown-up.'
    else if(soon)prep='Almost time! '+prep
  }
  const period=calm?'quiet':h<12?'morning':'afternoon'
  const pool=calm?quiet:topic?.ideas??play
  const offset=(Date.parse(day)/86400000+index+(period==='afternoon'?1:0))%pool.length
  const ideas=[...pool.slice(offset),...pool.slice(0,offset)]
  if(calm&&!closed&&quietPlay[kind])ideas.unshift(quietPlay[kind])
  return {kind,prep,period,ideas:ideas.slice(0,3)}
}
