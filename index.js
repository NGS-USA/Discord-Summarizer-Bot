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

client.once('ready', () => {
  console.log(`Online as ${client.user.tag}`);
});

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  if (!message.channel.isThread()) return;
  if (!message.mentions.has(client.user)) return;

  const thread = message.channel;

  try {
    const starterMessage = await thread.fetchStarterMessage();
    if (!starterMessage) {
      await message.reply("Couldn't find the original post.");
      return;
    }

    await message.reply('Summarizing...');

    const aiResponse = await anthropic.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 300,
      messages: [{
        role: 'user',
        content: `Summarize this Discord post in 3-5 sentences:\n\n${starterMessage.content}`
      }]
    });

    const summary = aiResponse.content[0].text;

    const targetChannel = await client.channels.fetch(process.env.TARGET_CHANNEL_ID);
    if (!targetChannel) {
      await message.reply("Couldn't find the target channel.");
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

    await message.reply(`Done! Summary posted in <#${newThread.id}>`);

  } catch (err) {
    console.error(err);
    await message.reply('Something went wrong.');
  }
});

client.login(process.env.DISCORD_TOKEN);