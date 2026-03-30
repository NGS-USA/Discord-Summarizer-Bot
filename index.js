const { Client, GatewayIntentBits, ChannelType } = require('discord.js');
const Anthropic = require('@anthropic-ai/sdk');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const CHANNEL_MAP = {
  'send to snco': '1487946210735292520',
  'send to jnco': '1487946170889146499',
};

client.once('ready', () => {
  console.log(`Online as ${client.user.tag}`);
});

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (!message.channel.isThread()) return;
  if (!message.mentions.has(client.user)) return;

  const content = message.content.toLowerCase();
  const matchedKey = Object.keys(CHANNEL_MAP).find(key => content.includes(key));

  if (!matchedKey) {
    const validCommands = Object.keys(CHANNEL_MAP).map(k => `"${k}"`).join(', ');
    await message.reply(`Please include a destination. Valid options: ${validCommands}`);
    return;
  }

  const targetChannelId = CHANNEL_MAP[matchedKey];
  const thread = message.channel;

  try {
    const starterMessage = await thread.fetchStarterMessage();
    if (!starterMessage) {
      await thread.send('Failed to retrieve the original post. No summary was sent.');
      return;
    }

    await thread.send('Summarizing and sending — one moment...');

    const aiResponse = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 300,
      messages: [{
        role: 'user',
        content: `Summarize this Discord post in 3-5 sentences:\n\n${starterMessage.content}`
      }]
    });

    const summary = aiResponse.content[0].text;

    const targetChannel = await client.channels.fetch(targetChannelId);
    if (!targetChannel) {
      await thread.send('Failed to find the target channel. Please check the channel ID in the bot config.');
      return;
    }

    const newThread = await targetChannel.threads.create({
      name: `Summary: ${thread.name}`.slice(0, 100),
      type: ChannelType.PublicThread,
      autoArchiveDuration: 1440,
    });

    await newThread.send(
      `**Summary of [${thread.name}](${starterMessage.url})**\n\n${summary}`
    );

    await thread.send(`Summary successfully posted to <#${newThread.id}>.`);

  } catch (err) {
    console.error(err);
    await thread.send('Something went wrong and the summary could not be sent. Please try again or contact an admin.');
  }
});

client.login(process.env.DISCORD_TOKEN);